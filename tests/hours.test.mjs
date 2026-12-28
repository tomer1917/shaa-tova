import test from 'node:test'; import assert from 'node:assert/strict';
import * as H from '../app/js/hours.js';

test('the example from the brief: 11:00 to 12:29', () => {
  const v = r => H.evaluate({ mode: 'window', start: '11:00', end: '12:29', rounding: r });
  assert.equal(v('none').minutes, 89); assert.equal(H.num(v('none').hours), '1.98'); assert.equal(v('up').hours, 2); assert.equal(v('down').hours, 1);
});
test('regular hours become academic hours of 45 minutes', () => {
  const v = (hours, minutes, rounding = 'none') => H.evaluate({ mode: 'regular', hours, minutes, rounding });
  assert.equal(v('3', '0').hours, 4); assert.equal(v('3', '0').fraction, false); assert.equal(v('1', '30').hours, 2);
  assert.equal(H.num(v('1', '0').hours), '1.33'); assert.equal(v('1', '0', 'up').hours, 2); assert.equal(v('1', '0', 'down').hours, 1);
  assert.equal(v('0.75', '').hours, 1); assert.equal(v('', '45').hours, 1); assert.equal(v('0', '0'), null); assert.equal(v('x', '5'), null);
});
test('whole results are never pushed by rounding', () => { for (let n = 1; n <= 2000; n++) { const o = H.roundingOptions(n * 45); assert.deepEqual([o.exact, o.up, o.down, o.fraction], [n, n, n, false]); } });
test('every minute count rounds to its two neighbours', () => { for (let m = 1; m < 1440; m++) { const o = H.roundingOptions(m); assert.ok(o.down * 45 <= m && m <= o.up * 45 && o.up - o.down === (m % 45 ? 1 : 0), `${m}`); } });
test('academic hours pass through unchanged', () => { assert.equal(H.evaluate({ mode: 'academic', academic: '2,5' }).hours, 2.5); for (const bad of ['', '0', '-1', '1e3', 'שתיים', '1.2.3']) assert.equal(H.evaluate({ mode: 'academic', academic: bad }), null); });
test('windows cross midnight and reject nonsense', () => {
  assert.equal(H.windowMinutes('23:00', '00:30'), 90); assert.ok(H.crossesMidnight('23:00', '00:30')); assert.equal(H.windowMinutes('10:00', '10:00'), 0);
  assert.equal(H.windowMinutes('25:00', '10:00'), null); assert.equal(H.windowMinutes('', '10:00'), null); assert.equal(H.evaluate({ mode: 'window', start: '10:00', end: '10:00', rounding: 'none' }), null);
});
test('sums do not drift', () => {
  const third = H.toAcademic(60), t = H.totals({ goal: 80, initial: 0, reports: Array.from({ length: 60 }, () => ({ hours: third })) });
  assert.equal(t.done, 80); assert.equal(t.reached, true); assert.equal(t.left, 0); assert.equal(t.over, 0); assert.equal(t.fraction, 1);
  const o = H.totals({ goal: 10, initial: 9.5, reports: [{ hours: 2 }] }); assert.deepEqual([o.done, o.over, o.left, o.fraction], [11.5, 1.5, 0, 1]);
});
test('Hebrew phrases', () => {
  const p = { 45: '45 דקות', 60: 'שעה', 61: 'שעה ודקה', 75: 'שעה ורבע', 89: 'שעה ו־29 דקות', 90: 'שעה וחצי', 120: 'שעתיים', 150: 'שעתיים וחצי', 200: '3 שעות ו־20 דקות', 1: 'דקה אחת', 30: 'חצי שעה' };
  for (const [m, s] of Object.entries(p)) assert.equal(H.durationPhrase(Number(m)), s);
  assert.equal(H.academicPhrase(1), 'שעה אקדמית אחת'); assert.equal(H.academicPhrase(1.33), '1.33 שעות אקדמיות'); assert.equal(H.num(1234.5), '1,234.5');
});
test('dates', () => {
  const now = new Date(2026, 11, 28);
  assert.equal(H.longDate('2026-12-22', now), 'יום שלישי, 22 בדצמבר'); assert.equal(H.longDate('2025-02-01', now), 'שבת, 1 בפברואר 2025'); assert.equal(H.longDate(null), 'ללא תאריך');
  assert.equal(H.shiftDay('2026-03-01', -1), '2026-02-28'); assert.equal(H.shiftDay('2028-03-01', -1), '2028-02-29'); assert.equal(H.parseDay('2026-02-30'), null); assert.equal(H.slashDate('2026-02-03'), '03/02/2026'); assert.equal(H.monthName('2025-11-01', now), 'נובמבר 2025');
  // Clock changes in Israel must not shift a day.
  for (let d = '2026-01-01'; d < '2027-01-01'; d = H.shiftDay(d, 1)) assert.equal(H.shiftDay(H.shiftDay(d, 1), -1), d);
});
test('rounding is mentioned only when it changed the number', () => { assert.equal(H.roundingNote({ hours: 2, minutes: 89 }), 'עוגל למעלה'); assert.equal(H.roundingNote({ hours: 1, minutes: 89 }), 'עוגל למטה'); assert.equal(H.roundingNote({ hours: 4, minutes: 180 }), ''); assert.equal(H.roundingNote({ hours: 2, minutes: null }), ''); assert.equal(H.roundingNote({ hours: H.toAcademic(89), minutes: 89 }), ''); });
test('typing a time in 24-hour form', () => {
  const hours = t => { const v = H.typedHours(t); return `${v.hours}|${v.rest}`; }, minutes = t => { const v = H.typedMinutes(t); return `${v.minutes}|${v.full}`; };
  for (const [typed, want] of [['', '|null'], ['0', '0|null'], ['1', '1|null'], ['2', '2|null'], ['3', '03|'], ['9', '09|'], ['00', '00|'], ['11', '11|'], ['19', '19|'], ['23', '23|'], ['24', '00|'], ['25', '02|5'], ['1:', '01|'], ['1129', '11|29'], ['11:29', '11|29'], ['9:05', '09|05'], ['1:30', '01|30'], ['24:00', '00|00'], ['930', '09|30'], [' 16.45 ', '16|45'], ['ab', '|null']]) assert.equal(hours(typed), want, `hours: ${typed}`);
  for (const [typed, want] of [['', '|false'], ['0', '0|false'], ['5', '5|false'], ['6', '06|true'], ['00', '00|true'], ['29', '29|true'], ['59', '59|true'], ['60', '06|true'], ['305', '30|true'], ['x', '|false']]) assert.equal(minutes(typed), want, `minutes: ${typed}`);
  for (let h = 0; h < 24; h++) assert.notEqual(H.parseTime(`${H.typedHours(String(h).padStart(2, '0')).hours}:00`), null);
});
