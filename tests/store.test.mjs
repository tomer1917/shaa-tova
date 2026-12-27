import test from 'node:test'; import assert from 'node:assert/strict';
import { Store, KEY, cleanReport, cleanState, sortReports, recentValues, LIMITS } from '../app/js/store.js';
const memory = (seed = {}) => { const m = new Map(Object.entries(seed)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, m }; };
const fresh = () => { const box = memory(), s = new Store(box); s.setup({ initial: 12, goal: 80 }); return { box, s }; };

test('the record survives closing and opening', () => {
  const { box, s } = fresh(); const r = s.add({ date: '2026-12-22', mode: 'window', hours: 2, minutes: 89, rounding: 'up', start: '11:00', end: '12:29', place: ' ספרייה ', subject: 'שברים', notes: '' });
  const again = new Store(box); assert.deepEqual(again.state, s.state); assert.equal(again.state.reports[0].id, r.id); assert.equal(again.state.reports[0].place, 'ספרייה'); assert.equal(again.state.prefs.mode, 'window'); assert.equal(again.state.prefs.rounding, 'up');
});
test('edit, remove and undo', () => {
  const { s } = fresh(); const a = s.add({ mode: 'academic', hours: 1 }), b = s.add({ mode: 'academic', hours: 2 }), c = s.add({ mode: 'academic', hours: 3 });
  s.update(b.id, { hours: 5 }); assert.equal(s.state.reports[1].hours, 5); assert.equal(s.state.reports[1].createdAt, b.createdAt);
  const gone = s.remove(b.id); assert.deepEqual(s.state.reports.map(r => r.id), [a.id, c.id]); s.restore(gone); s.restore(gone); assert.deepEqual(s.state.reports.map(r => r.id), [a.id, b.id, c.id]);
  assert.equal(s.remove('nope'), null); assert.throws(() => s.update('nope', {})); assert.throws(() => s.add({ mode: 'academic', hours: 0 })); assert.equal(s.state.reports.length, 3);
});
test('a full phone keeps the old record', () => { const { box, s } = fresh(); const before = box.m.get(KEY); box.setItem = () => { throw new Error('QuotaExceededError'); }; assert.throws(() => s.add({ mode: 'academic', hours: 1 })); assert.equal(s.state.reports.length, 0); assert.equal(box.m.get(KEY), before); });
test('damaged data is set aside, not deleted', () => { const box = memory({ [KEY]: '{oops' }), s = new Store(box); assert.equal(s.state, null); assert.ok(s.damaged); assert.equal(box.m.get(KEY + ':damaged'), '{oops'); });
test('backup round trip', () => { const { s } = fresh(); s.add({ mode: 'academic', hours: 1.5, notes: 'א\nב "ג" <b>' }); assert.deepEqual(Store.readBackup(s.backup()), s.state); for (const bad of ['', '{}', '[]', 'null', '{"app":"x"}', JSON.stringify({ app: KEY, data: { goal: 0 } })]) assert.equal(Store.readBackup(bad), null); });
test('hostile input is cleaned', () => {
  const s = cleanState({ goal: 80, initial: -5, reports: [null, 3, { hours: 'x' }, { hours: 2, date: '2026-02-31', id: '<img>', mode: 'zzz', place: { a: 1 }, subject: 'x'.repeat(900) }, { hours: 1, id: 'same' }, { hours: 1, id: 'same' }], prefs: { mode: '__proto__', name: 7 } });
  assert.equal(s.initial, 0); assert.equal(s.reports.length, 3); assert.equal(s.reports[0].date, null); assert.match(s.reports[0].id, /^\w+$/); assert.equal(s.reports[0].subject.length, LIMITS.subject); assert.notEqual(s.reports[1].id, s.reports[2].id); assert.equal(s.prefs.mode, 'academic');
  assert.equal(cleanReport({ hours: Infinity }), null); assert.equal(cleanReport({ hours: 1, mode: 'window', start: '10:00' }).mode, 'academic'); assert.equal(cleanState({ goal: -1 }), null);
});
test('order and suggestions', () => {
  const r = [{ id: 'a', date: '2026-01-01', createdAt: 5, place: 'ב' }, { id: 'b', date: '2026-03-01', createdAt: 1, place: 'א' }, { id: 'c', date: '2026-03-01', createdAt: 9, place: 'א' }];
  assert.deepEqual(sortReports(r).map(x => x.id), ['c', 'b', 'a']); assert.deepEqual(recentValues(r, 'place'), ['א', 'ב']);
});
