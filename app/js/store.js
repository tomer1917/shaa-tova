// Everything the app remembers. One JSON record in localStorage, nothing leaves the device.
import { parseDay, parseTime } from './hours.js';

export const KEY = 'shaa-tova';
const VERSION = 1;
const MODES = ['academic', 'regular', 'window'];
const ROUNDINGS = ['none', 'up', 'down'];
export const LIMITS = { hours: 10000, place: 80, subject: 80, notes: 1000, name: 80, reports: 5000 };

const text = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const amount = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= LIMITS.hours ? v : null);
const stamp = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Accepts anything and returns a safe report, or null when it is not one. */
export function cleanReport(r) {
  if (!r || typeof r !== 'object') return null;
  const hours = amount(r.hours);
  if (hours === null || hours === 0) return null;
  const mode = MODES.includes(r.mode) ? r.mode : 'academic';
  const out = {
    id: typeof r.id === 'string' && /^[\w-]{1,40}$/.test(r.id) ? r.id : newId(),
    date: parseDay(r.date) ? r.date : null,
    mode,
    hours,
    minutes: mode === 'academic' ? null : amount(r.minutes),
    rounding: ROUNDINGS.includes(r.rounding) ? r.rounding : 'none',
    start: mode === 'window' && parseTime(r.start) !== null ? r.start.slice(0, 5) : null,
    end: mode === 'window' && parseTime(r.end) !== null ? r.end.slice(0, 5) : null,
    place: text(r.place, LIMITS.place),
    subject: text(r.subject, LIMITS.subject),
    notes: text(r.notes, LIMITS.notes),
    createdAt: stamp(r.createdAt) || Date.now(),
    updatedAt: stamp(r.updatedAt) || stamp(r.createdAt) || Date.now(),
  };
  // A converted report that lost its source falls back to a plain academic amount.
  if (mode === 'regular' && !out.minutes) out.mode = 'academic';
  if (mode === 'window' && (!out.start || !out.end || !out.minutes)) { out.mode = 'academic'; out.start = out.end = null; }
  if (out.mode === 'academic') { out.minutes = null; out.rounding = 'none'; }
  return out;
}

/** Accepts anything and returns a safe state, or null when there is no goal in it. */
export function cleanState(s) {
  if (!s || typeof s !== 'object') return null;
  const goal = amount(s.goal);
  if (!goal) return null;
  const seen = new Set();
  const reports = (Array.isArray(s.reports) ? s.reports : []).slice(0, LIMITS.reports).map(cleanReport).filter(Boolean)
    .map(r => { while (seen.has(r.id)) r.id = newId(); seen.add(r.id); return r; });
  const p = s.prefs && typeof s.prefs === 'object' ? s.prefs : {};
  return {
    v: VERSION,
    rev: stamp(s.rev) || 1,
    goal,
    initial: amount(s.initial) ?? 0,
    reports,
    prefs: {
      mode: MODES.includes(p.mode) ? p.mode : 'academic',
      rounding: ROUNDINGS.includes(p.rounding) ? p.rounding : 'none',
      name: text(p.name, LIMITS.name),
      installSeen: p.installSeen === true,
    },
    createdAt: stamp(s.createdAt) || Date.now(),
  };
}

/** Newest first. Reports without a date sit by the moment they were written. */
export function sortReports(reports) {
  const key = r => (r.date ? parseDay(r.date).getTime() + 86399999 : r.createdAt);
  return [...reports].sort((a, b) => key(b) - key(a) || b.createdAt - a.createdAt);
}

/** The last few different values typed into a field, most recent first. */
export function recentValues(reports, field, count = 3) {
  const out = [];
  for (const r of [...reports].sort((a, b) => b.createdAt - a.createdAt)) {
    const v = r[field];
    if (v && !out.includes(v)) out.push(v);
    if (out.length === count) break;
  }
  return out;
}

export class Store {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    this.state = null;
    this.damaged = false;
    this.listeners = new Set();
    this.reload();
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { this.listeners.forEach(fn => fn(this.state)); }

  /** Reads the record again. Unreadable data is set aside, never deleted. */
  reload() {
    let raw = null;
    try { raw = this.storage.getItem(KEY); } catch { /* storage is blocked */ }
    if (raw === null) { this.state = null; return this.state; }
    let parsed = null;
    try { parsed = cleanState(JSON.parse(raw)); } catch { /* not JSON */ }
    if (!parsed) {
      this.damaged = true;
      try { this.storage.setItem(KEY + ':damaged', raw); } catch { /* keep going */ }
    }
    this.state = parsed;
    return this.state;
  }

  /** Writes `next`. Throws when the browser refuses, and the old state stays in place. */
  commit(next) {
    const record = { ...next, rev: (this.state?.rev ?? 0) + 1 };
    const raw = JSON.stringify(record);
    this.storage.setItem(KEY, raw);
    if (this.storage.getItem(KEY) !== raw) throw new Error('storage did not keep the record');
    this.state = record;
    this.emit();
    return record;
  }

  setup({ initial, goal }) {
    const state = cleanState({ goal, initial, reports: [], createdAt: Date.now() });
    if (!state) throw new Error('a goal is required');
    return this.commit(state);
  }

  setGoal({ initial, goal }) {
    if (!amount(goal) || amount(initial) === null) throw new Error('bad goal');
    return this.commit({ ...this.state, goal, initial });
  }

  setPrefs(patch) { return this.commit({ ...this.state, prefs: { ...this.state.prefs, ...patch } }); }

  add(report) {
    const r = cleanReport({ ...report, id: newId(), createdAt: Date.now(), updatedAt: Date.now() });
    if (!r) throw new Error('bad report');
    this.commit({ ...this.state, reports: [...this.state.reports, r], prefs: this.learn(r) });
    return r;
  }

  update(id, patch) {
    const old = this.state.reports.find(r => r.id === id);
    if (!old) throw new Error('no such report');
    const r = cleanReport({ ...old, ...patch, id, createdAt: old.createdAt, updatedAt: Date.now() });
    if (!r) throw new Error('bad report');
    this.commit({ ...this.state, reports: this.state.reports.map(x => (x.id === id ? r : x)) });
    return r;
  }

  /** Removes a report and returns what `restore` needs to put it back. */
  remove(id) {
    const index = this.state.reports.findIndex(r => r.id === id);
    if (index < 0) return null;
    const report = this.state.reports[index];
    this.commit({ ...this.state, reports: this.state.reports.filter(r => r.id !== id) });
    return { report, index };
  }

  restore({ report, index }) {
    if (this.state.reports.some(r => r.id === report.id)) return;
    const reports = [...this.state.reports];
    reports.splice(index, 0, report);
    this.commit({ ...this.state, reports });
  }

  /** The next report opens in the way the last one was entered. */
  learn(r) {
    return { ...this.state.prefs, mode: r.mode, ...(r.mode === 'academic' ? {} : { rounding: r.rounding }) };
  }

  wipe() {
    this.storage.removeItem(KEY);
    this.storage.removeItem(KEY + ':damaged');
    this.state = null;
    this.emit();
  }

  backup() { return JSON.stringify({ app: KEY, savedAt: new Date().toISOString(), data: this.state }, null, 1); }

  /** Reads a backup file without changing anything. Null when it is not one of ours. */
  static readBackup(raw) {
    try {
      const parsed = JSON.parse(raw);
      return parsed?.app === KEY ? cleanState(parsed.data) : null;
    } catch { return null; }
  }

  replace(state) {
    const next = cleanState(state);
    if (!next) throw new Error('bad state');
    return this.commit(next);
  }
}
