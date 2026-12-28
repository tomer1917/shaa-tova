// Hour math and Hebrew phrasing. Pure functions, no DOM.
// Everything is counted in minutes and shown in academic hours of 45 minutes.

export const ACADEMIC_MINUTES = 45;
export const DAY_MINUTES = 24 * 60;

const clean = n => Math.round(n * 1e6) / 1e6;

export const toAcademic = minutes => clean(minutes / ACADEMIC_MINUTES);
/** Back to minutes, to the nearest thousandth, so 1.333333 is the 60 minutes it came from. */
export const toMinutes = academic => Math.round(academic * ACADEMIC_MINUTES * 1000) / 1000;

/** Parses "2", "1.5", "1,5" or " 2 ". Returns null for anything that is not a number of zero or more. */
export function parseNumber(text) {
  const t = String(text ?? '').trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** "11:29" becomes minutes since midnight, or null. */
export function parseTime(text) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(String(text ?? ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * What was typed into the hours box of a 24-hour time. `rest` belongs in the minutes box, and null means that
 * another digit may still come: "1" can turn into 16, but "9" can only be nine o'clock.
 */
export function typedHours(text) {
  const split = /^\D*(\d{1,2})\D+(\d*)/.exec(text), d = String(text).replace(/\D/g, '');
  if (split && Number(split[1]) <= 24) return { hours: Number(split[1]) === 24 ? '00' : split[1].padStart(2, '0'), rest: split[2] };
  if (d.length < 2) return d > '2' ? { hours: `0${d}`, rest: '' } : { hours: d, rest: null };
  const two = Number(d.slice(0, 2));
  if (two > 24) return { hours: `0${d[0]}`, rest: d.slice(1) };
  return { hours: two === 24 ? '00' : d.slice(0, 2), rest: d.slice(2) };              // midnight is also written 24:00
}

/** The same for the minutes box, where `full` says that no more digits can follow. */
export function typedMinutes(text) {
  const d = String(text).replace(/\D/g, '');
  if (d.length < 2) return d > '5' ? { minutes: `0${d}`, full: true } : { minutes: d, full: false };
  return { minutes: Number(d.slice(0, 2)) < 60 ? d.slice(0, 2) : `0${d[0]}`, full: true };
}

/** Length of a time window. An end before the start means the session ran past midnight. */
export function windowMinutes(start, end) {
  const a = parseTime(start), b = parseTime(end);
  if (a === null || b === null) return null;
  return b >= a ? b - a : b - a + DAY_MINUTES;
}

export const crossesMidnight = (start, end) => {
  const a = parseTime(start), b = parseTime(end);
  return a !== null && b !== null && b < a;
};

/** The three results a conversion can end in. `fraction` says whether rounding matters at all. */
export function roundingOptions(minutes) {
  const exact = toAcademic(minutes);
  return { exact, up: Math.ceil(exact), down: Math.floor(exact), fraction: !Number.isInteger(exact) };
}

export function applyRounding(minutes, rounding) {
  const o = roundingOptions(minutes);
  return rounding === 'up' ? o.up : rounding === 'down' ? o.down : o.exact;
}

/** Says that a report was rounded, only when rounding really changed the number. */
export const roundingNote = r => (r.minutes && Math.abs(r.hours - toAcademic(r.minutes)) > 1e-6 ? (r.hours > toAcademic(r.minutes) ? 'עוגל למעלה' : 'עוגל למטה') : '');

/** Turns a report form into the amount it is worth, or null while something is missing. */
export function evaluate(entry) {
  if (entry.mode === 'academic') {
    const n = parseNumber(entry.academic);
    if (n === null || n <= 0) return null;
    return { minutes: toMinutes(n), hours: clean(n), converted: false, fraction: false };
  }
  let minutes = null;
  if (entry.mode === 'regular') {
    const h = parseNumber(entry.hours === '' ? 0 : entry.hours), m = parseNumber(entry.minutes === '' ? 0 : entry.minutes);
    if (h !== null && m !== null) minutes = clean(h * 60 + m);
  } else if (entry.mode === 'window') {
    minutes = windowMinutes(entry.start, entry.end);
  }
  if (minutes === null || minutes <= 0) return null;
  const o = roundingOptions(minutes);
  return { minutes, hours: applyRounding(minutes, entry.rounding), converted: true, ...o };
}

/** Where the volunteer stands. Sums run in minutes so thirds of an hour do not drift. */
export function totals(state) {
  const reported = state.reports.reduce((sum, r) => sum + toMinutes(r.hours), 0);
  const done = toAcademic(toMinutes(state.initial) + reported);
  return {
    initial: state.initial,
    reported: toAcademic(reported),
    done,
    goal: state.goal,
    left: Math.max(0, clean(state.goal - done)),
    over: Math.max(0, clean(done - state.goal)),
    fraction: state.goal > 0 ? Math.min(1, done / state.goal) : 0,
    reached: state.goal > 0 && done >= state.goal - 1e-6,
  };
}

// ---------- Hebrew phrasing ----------

/** Up to two decimals, no trailing zeros. */
export function num(n) {
  const [whole, rest] = String(Math.round((n + Number.EPSILON) * 100) / 100).split('.');
  return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (rest ? `.${rest}` : '');
}

/** "שעה אקדמית אחת", "7 שעות אקדמיות". */
export const academicPhrase = n => (num(n) === '1' ? 'שעה אקדמית אחת' : `${num(n)} שעות אקדמיות`);

export const reportCount = n => (n === 1 ? 'דיווח אחד' : `${num(n)} דיווחים`);

/** Regular clock time in words: 90 is "שעה וחצי", 89 is "שעה ו־29 דקות". */
export function durationPhrase(minutes) {
  const total = Math.round(minutes * 100) / 100;
  const h = Math.floor(total / 60), m = Math.round((total - h * 60) * 100) / 100;
  const hours = h === 0 ? '' : h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${num(h)} שעות`;
  if (m === 0) return hours || '0 דקות';
  if (h > 0 && m === 30) return `${hours} וחצי`;
  if (h > 0 && m === 15) return `${hours} ורבע`;
  const mins = m === 1 ? 'דקה' : `${num(m)} דקות`;
  if (!hours) return m === 1 ? 'דקה אחת' : m === 30 ? 'חצי שעה' : mins;
  return m === 1 ? `${hours} ודקה` : `${hours} ו־${mins}`;
}

/** 90 becomes "1:30". */
export function clock(minutes) {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// ---------- Dates ----------

export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function shiftDay(iso, days) {
  const d = parseDay(iso);
  d.setDate(d.getDate() + days);
  return isoDay(d);
}

/** Local midnight for "2026-12-22". Null when the text is not a real calendar day. */
export function parseDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  d.setFullYear(Number(m[1]));
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

export const weekday = iso => { const d = parseDay(iso); return d ? (d.getDay() === 6 ? 'שבת' : `יום ${DAYS[d.getDay()]}`) : ''; };
export const monthName = (iso, now = new Date()) => { const d = parseDay(iso); return d ? `${MONTHS[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear()}` : ''; };

/** "יום שלישי, 22 בדצמבר", with the year only when it is not the current one. */
export function longDate(iso, now = new Date()) {
  const d = parseDay(iso);
  if (!d) return 'ללא תאריך';
  const year = d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${weekday(iso)}, ${d.getDate()} ב${MONTHS[d.getMonth()]}${year}`;
}

/** "היום", "אתמול", or the long date. */
export function friendlyDate(iso, now = new Date()) {
  if (!iso) return 'ללא תאריך';
  const today = isoDay(now);
  return iso === today ? 'היום' : iso === shiftDay(today, -1) ? 'אתמול' : longDate(iso, now);
}

/** "22/12/2026" for the exported files. */
export const slashDate = iso => { const d = parseDay(iso); return d ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : ''; };
