// Everything the app remembers. One JSON record in localStorage, nothing leaves the device.
// The record is a list of volunteerings, each with a name, a goal and reports of its own, and says which one is on show.
import { parseDay, parseTime } from './hours.js';

export const KEY = 'shaa-tova';
const VERSION = 2;
const MODES = ['academic', 'regular', 'window'];
const ROUNDINGS = ['none', 'up', 'down'];
export const LIMITS = { hours: 10000, place: 80, subject: 80, notes: 1000, name: 80, reports: 5000, counter: 40, counters: 12 };

const text = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const amount = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= LIMITS.hours ? v : null);
const stamp = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const isId = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);

/** Whether two names would look the same in a list. */
export const sameName = (a, b) => [a, b].map(v => v.trim().replace(/\s+/g, ' ').toLowerCase()).every((v, _, all) => v === all[0]);

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Accepts anything and returns a safe report, or null when it is not one. */
export function cleanReport(r) {
  if (!r || typeof r !== 'object') return null;
  const hours = amount(r.hours);
  if (hours === null || hours === 0) return null;
  const mode = MODES.includes(r.mode) ? r.mode : 'academic';
  const out = {
    id: isId(r.id) ? r.id : newId(),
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

/** Accepts anything and returns a safe volunteering, or null when there is no goal in it. `seen` holds the ids in use. */
function cleanCounter(c, seen = new Set()) {
  if (!c || typeof c !== 'object') return null;
  const goal = amount(c.goal);
  if (!goal) return null;
  const own = item => { while (seen.has(item.id)) item.id = newId(); seen.add(item.id); return item; };
  return own({
    id: isId(c.id) ? c.id : newId(),
    name: text(c.name, LIMITS.counter),
    goal,
    initial: amount(c.initial) ?? 0,
    reports: (Array.isArray(c.reports) ? c.reports : []).slice(0, LIMITS.reports).map(cleanReport).filter(Boolean).map(own),
    createdAt: stamp(c.createdAt) || Date.now(),
  });
}

/** Accepts anything and returns a safe state, or null when there is no volunteering in it. */
export function cleanState(s) {
  if (!s || typeof s !== 'object') return null;
  // Version 1 held one volunteering, without a name, directly in the record.
  const list = Array.isArray(s.counters) ? s.counters.slice(0, LIMITS.counters) : [{ ...s, id: 'first', name: '' }];
  const seen = new Set(), counters = list.map(c => cleanCounter(c, seen)).filter(Boolean);
  if (!counters.length) return null;
  const p = s.prefs && typeof s.prefs === 'object' ? s.prefs : {};
  return {
    v: VERSION,
    rev: stamp(s.rev) || 1,
    active: counters.some(c => c.id === s.active) ? s.active : counters[0].id,
    counters,
    prefs: {
      mode: MODES.includes(p.mode) ? p.mode : 'academic',
      rounding: ROUNDINGS.includes(p.rounding) ? p.rounding : 'none',
      name: text(p.name, LIMITS.name),
      installSeen: p.installSeen === true,
    },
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

  // ---------- volunteerings ----------

  find(id) { return this.state?.counters.find(c => c.id === id) ?? null; }

  /** The volunteering on show. Every part of the app looks at the same one. */
  get counter() { return this.find(this.state?.active); }

  /** The volunteering that a report belongs to. */
  holder(reportId) { return this.state?.counters.find(c => c.reports.some(r => r.id === reportId)) ?? null; }

  /** Two volunteerings with one name could not be told apart. */
  taken(name, except) { return Boolean(this.state?.counters.some(c => c.id !== except && c.name && sameName(c.name, name))); }

  with(id, patch) { return { ...this.state, counters: this.state.counters.map(c => (c.id === id ? { ...c, ...patch } : c)) }; }

  /** The first volunteering, or one more next to the others. It goes on show right away. */
  addCounter({ name, initial, goal }) {
    const c = cleanCounter({ name, initial, goal }), others = this.state?.counters ?? [];
    if (!c?.name || amount(initial) === null || others.length >= LIMITS.counters) throw new Error('bad volunteering');
    this.commit(cleanState({ ...this.state, active: c.id, counters: [...others, c] }));
    return c;
  }

  editCounter(id, { name, initial, goal }) {
    const called = text(name, LIMITS.counter);
    if (!this.find(id) || !called || !amount(goal) || amount(initial) === null) throw new Error('bad volunteering');
    return this.commit(this.with(id, { name: called, initial, goal }));
  }

  /** Shows another volunteering. This is only a view, so it works even when the phone is too full to remember it. */
  select(id) {
    if (!this.find(id) || id === this.state.active) return;
    const next = { ...this.state, active: id };
    try { this.commit(next); } catch { this.state = next; this.emit(); }
  }

  /** Removes a volunteering with all its reports and returns what `restoreCounter` needs. The last one always stays. */
  removeCounter(id) {
    const { counters, active } = this.state, index = counters.findIndex(c => c.id === id);
    if (index < 0 || counters.length === 1) return null;
    const rest = counters.filter(c => c.id !== id);
    this.commit({ ...this.state, counters: rest, active: active === id ? rest[Math.max(0, index - 1)].id : active });
    return { counter: counters[index], index };
  }

  restoreCounter({ counter, index }) {
    if (!this.state || this.find(counter.id)) return;
    const counters = [...this.state.counters];
    counters.splice(index, 0, counter);
    this.commit({ ...this.state, counters, active: counter.id });
  }

  setPrefs(patch) { return this.commit({ ...this.state, prefs: { ...this.state.prefs, ...patch } }); }

  // ---------- reports ----------

  /** Adds a report to a volunteering, the one on show unless `to` names another, and puts that one on show. */
  add(report, to) {
    const c = this.find(to) ?? this.counter, r = cleanReport({ ...report, id: newId(), createdAt: Date.now(), updatedAt: Date.now() });
    if (!r) throw new Error('bad report');
    this.commit({ ...this.with(c.id, { reports: [...c.reports, r] }), active: c.id, prefs: this.learn(r) });
    return r;
  }

  /** Changes a report. When `to` names another volunteering, the report moves there. */
  update(id, patch, to) {
    const from = this.holder(id), old = from?.reports.find(r => r.id === id);
    if (!old) throw new Error('no such report');
    const r = cleanReport({ ...old, ...patch, id, createdAt: old.createdAt, updatedAt: Date.now() });
    if (!r) throw new Error('bad report');
    const next = this.find(to) ?? from;
    this.commit({ ...this.state, counters: this.state.counters.map(c => {
      if (c === from && c === next) return { ...c, reports: c.reports.map(x => (x.id === id ? r : x)) };
      return c === from ? { ...c, reports: c.reports.filter(x => x.id !== id) } : c === next ? { ...c, reports: [...c.reports, r] } : c;
    }) });
    return r;
  }

  /** Removes a report and returns what `restore` needs to put it back. */
  remove(id) {
    const c = this.holder(id);
    if (!c) return null;
    const index = c.reports.findIndex(r => r.id === id), report = c.reports[index];
    this.commit(this.with(c.id, { reports: c.reports.filter(r => r.id !== id) }));
    return { report, index, counter: c.id };
  }

  /** Puts a report back where it was, and shows that place. */
  restore({ report, index, counter }) {
    const c = this.find(counter);
    if (!c || this.holder(report.id)) return;
    const reports = [...c.reports];
    reports.splice(index, 0, report);
    this.commit({ ...this.with(c.id, { reports }), active: c.id });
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
