import test from 'node:test'; import assert from 'node:assert/strict';
import { Store, KEY, cleanReport, cleanState, sortReports, recentValues, LIMITS } from '../app/js/store.js';
const memory = (seed = {}) => { const m = new Map(Object.entries(seed)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, m }; };
const fresh = () => { const box = memory(), s = new Store(box); s.addCounter({ name: 'ספרייה', initial: 12, goal: 80 }); return { box, s }; };
const hours = c => c.reports.map(r => r.hours);

test('the record survives closing and opening', () => {
  const { box, s } = fresh(); const r = s.add({ date: '2026-12-22', mode: 'window', hours: 2, minutes: 89, rounding: 'up', start: '11:00', end: '12:29', place: ' ספרייה ', subject: 'שברים', notes: '' });
  const again = new Store(box); assert.deepEqual(again.state, s.state); assert.equal(again.counter.reports[0].id, r.id); assert.equal(again.counter.reports[0].place, 'ספרייה'); assert.equal(again.state.prefs.mode, 'window'); assert.equal(again.state.prefs.rounding, 'up');
});
test('edit, remove and undo', () => {
  const { s } = fresh(); const a = s.add({ mode: 'academic', hours: 1 }), b = s.add({ mode: 'academic', hours: 2 }), c = s.add({ mode: 'academic', hours: 3 });
  s.update(b.id, { hours: 5 }); assert.equal(s.counter.reports[1].hours, 5); assert.equal(s.counter.reports[1].createdAt, b.createdAt);
  const gone = s.remove(b.id); assert.deepEqual(s.counter.reports.map(r => r.id), [a.id, c.id]); s.restore(gone); s.restore(gone); assert.deepEqual(s.counter.reports.map(r => r.id), [a.id, b.id, c.id]);
  assert.equal(s.remove('nope'), null); assert.throws(() => s.update('nope', {})); assert.throws(() => s.add({ mode: 'academic', hours: 0 })); assert.equal(s.counter.reports.length, 3);
});
test('a full phone keeps the old record', () => { const { box, s } = fresh(); const before = box.m.get(KEY); box.setItem = () => { throw new Error('QuotaExceededError'); }; assert.throws(() => s.add({ mode: 'academic', hours: 1 })); assert.equal(s.counter.reports.length, 0); assert.equal(box.m.get(KEY), before); });
test('damaged data is set aside, not deleted', () => { const box = memory({ [KEY]: '{oops' }), s = new Store(box); assert.equal(s.state, null); assert.ok(s.damaged); assert.equal(box.m.get(KEY + ':damaged'), '{oops'); });
test('backup round trip', () => { const { s } = fresh(); s.add({ mode: 'academic', hours: 1.5, notes: 'א\nב "ג" <b>' }); assert.deepEqual(Store.readBackup(s.backup()), s.state); for (const bad of ['', '{}', '[]', 'null', '{"app":"x"}', JSON.stringify({ app: KEY, data: { goal: 0 } })]) assert.equal(Store.readBackup(bad), null); });
test('hostile input is cleaned', () => {
  const state = cleanState({ goal: 80, initial: -5, reports: [null, 3, { hours: 'x' }, { hours: 2, date: '2026-02-31', id: '<img>', mode: 'zzz', place: { a: 1 }, subject: 'x'.repeat(900) }, { hours: 1, id: 'same' }, { hours: 1, id: 'same' }], prefs: { mode: '__proto__', name: 7 } });
  const [s] = state.counters; assert.equal(s.initial, 0); assert.equal(s.reports.length, 3); assert.equal(s.reports[0].date, null); assert.match(s.reports[0].id, /^\w+$/); assert.equal(s.reports[0].subject.length, LIMITS.subject); assert.notEqual(s.reports[1].id, s.reports[2].id); assert.equal(state.prefs.mode, 'academic');
  assert.equal(cleanReport({ hours: Infinity }), null); assert.equal(cleanReport({ hours: 1, mode: 'window', start: '10:00' }).mode, 'academic'); assert.equal(cleanState({ goal: -1 }), null);
});
test('order and suggestions', () => {
  const r = [{ id: 'a', date: '2026-01-01', createdAt: 5, place: 'ב' }, { id: 'b', date: '2026-03-01', createdAt: 1, place: 'א' }, { id: 'c', date: '2026-03-01', createdAt: 9, place: 'א' }];
  assert.deepEqual(sortReports(r).map(x => x.id), ['c', 'b', 'a']); assert.deepEqual(recentValues(r, 'place'), ['א', 'ב']);
});

// ---------- several volunteerings ----------

// Written by the first published version, byte for byte.
const V1 = '{"v":1,"rev":4,"goal":80,"initial":12,"reports":[{"id":"mxzmrz0gf9tgd3","date":"2026-12-22","mode":"window","hours":2,"minutes":89,"rounding":"up","start":"11:00","end":"12:29","place":"ספרייה","subject":"שברים","notes":"","createdAt":1798000000000,"updatedAt":1798000000000}],"prefs":{"mode":"window","rounding":"up","name":"נועה לוי","installSeen":true},"createdAt":1797000000000}';

test('a record from the first version opens with nothing lost', () => {
  const box = memory({ [KEY]: V1 }), s = new Store(box), old = JSON.parse(V1);
  assert.equal(s.damaged, false); assert.equal(s.state.counters.length, 1); assert.deepEqual(s.counter.reports, old.reports); assert.deepEqual([s.counter.goal, s.counter.initial, s.counter.name, s.counter.createdAt], [80, 12, '', old.createdAt]); assert.deepEqual(s.state.prefs, old.prefs);
  assert.equal(box.m.get(KEY), V1, 'reading must not write'); assert.equal(new Store(box).state.active, s.state.active, 'every window gives it the same id');
  s.add({ mode: 'academic', hours: 1 }); const again = new Store(box); assert.deepEqual(hours(again.counter), [2, 1]); assert.equal(JSON.parse(box.m.get(KEY)).v, 2); assert.equal(again.state.rev, 5);
  assert.deepEqual(hours(Store.readBackup(JSON.stringify({ app: KEY, savedAt: 'x', data: old })).counters[0]), [2], 'old backup files still open');
});
test('volunteerings are kept apart and the choice is remembered', () => {
  const { box, s } = fresh(); s.add({ mode: 'academic', hours: 1 }); const [a] = s.state.counters, b = s.addCounter({ name: ' מד״א ', initial: 0, goal: 60 });
  assert.equal(b.name, 'מד״א'); assert.equal(s.counter.id, b.id); s.add({ mode: 'academic', hours: 5 }); assert.deepEqual(s.state.counters.map(hours), [[1], [5]]);
  s.select(a.id); s.add({ mode: 'academic', hours: 2 }); assert.deepEqual(s.state.counters.map(hours), [[1, 2], [5]]); assert.equal(new Store(box).counter.id, a.id);
  s.add({ mode: 'academic', hours: 7 }, b.id); assert.deepEqual(s.state.counters.map(hours), [[1, 2], [5, 7]]); assert.equal(s.counter.id, b.id, 'the one that got the report is on show');
  s.select('nope'); assert.equal(s.counter.id, b.id);
});
test('a report can move, and an undo goes back to where it was', () => {
  const { s } = fresh(), r = s.add({ mode: 'academic', hours: 3 }), a = s.counter.id, b = s.addCounter({ name: 'ב', initial: 0, goal: 10 }).id;
  s.update(r.id, { hours: 4 }); assert.equal(s.find(a).reports[0].hours, 4); s.update(r.id, { notes: 'x' }, b); assert.deepEqual(s.state.counters.map(hours), [[], [4]]); assert.equal(s.find(b).reports[0].createdAt, r.createdAt); assert.equal(s.holder(r.id).id, b);
  s.select(b); const gone = s.remove(r.id); s.select(a); s.restore(gone); assert.deepEqual(s.state.counters.map(hours), [[], [4]]); assert.equal(s.counter.id, b);
  const again = s.remove(r.id); s.removeCounter(b); s.restore(again); assert.deepEqual(s.state.counters.map(hours), [[]], 'nowhere to go back to');
});
test('a volunteering can be changed, removed and brought back', () => {
  const { s } = fresh(), a = s.counter.id; assert.equal(s.removeCounter(a), null, 'the last one stays'); const b = s.addCounter({ name: 'ב', initial: 1, goal: 10 }).id, c = s.addCounter({ name: 'ג', initial: 0, goal: 10 }).id; s.select(b); s.add({ mode: 'academic', hours: 3 });
  s.editCounter(b, { name: 'בב', initial: 2, goal: 20 }); assert.deepEqual([s.counter.name, s.counter.initial, s.counter.goal, s.counter.reports.length], ['בב', 2, 20, 1]);
  const gone = s.removeCounter(b); assert.equal(s.counter.id, a); assert.deepEqual(s.state.counters.map(x => x.id), [a, c]); s.restoreCounter(gone); s.restoreCounter(gone); assert.deepEqual(s.state.counters.map(x => x.id), [a, b, c]); assert.equal(s.counter.id, b); assert.deepEqual(hours(s.counter), [3]);
});
test('every new volunteering needs a name, a goal and room', () => {
  const { s } = fresh(); for (const bad of [{ name: '  ', initial: 0, goal: 5 }, { name: 'א', initial: 0, goal: 0 }, { name: 'א', initial: null, goal: 5 }]) assert.throws(() => s.addCounter(bad)); assert.throws(() => s.editCounter(s.counter.id, { name: '', initial: 0, goal: 5 })); assert.equal(s.state.counters.length, 1); assert.equal(s.counter.name, 'ספרייה');
  assert.ok(s.taken(' ספרייה ')); assert.ok(!s.taken('ספרייה', s.counter.id)); assert.ok(!s.taken('אחר')); for (let i = 1; i < LIMITS.counters; i++) s.addCounter({ name: `n${i}`, initial: 0, goal: 5 }); assert.throws(() => s.addCounter({ name: 'more', initial: 0, goal: 5 })); assert.equal(s.state.counters.length, LIMITS.counters);
});
test('a full phone can still switch what is on show', () => { const { box, s } = fresh(), a = s.counter.id; s.addCounter({ name: 'ב', initial: 0, goal: 10 }); let told = 0; s.onChange(() => told++); box.setItem = () => { throw new Error('QuotaExceededError'); }; s.select(a); assert.equal(s.counter.id, a); assert.equal(told, 1); });
test('hostile lists of volunteerings are cleaned', () => {
  const s = cleanState({ active: 'gone', counters: [null, { goal: 0, name: 'x' }, { id: 'same', goal: 5, name: 'א'.repeat(99), reports: [{ id: 'r', hours: 1 }] }, { id: 'same', goal: 5, name: { a: 1 }, reports: [{ id: 'r', hours: 2 }] }] });
  assert.equal(s.counters.length, 2); assert.equal(s.active, s.counters[0].id); assert.notEqual(s.counters[0].id, s.counters[1].id); assert.notEqual(s.counters[0].reports[0].id, s.counters[1].reports[0].id, 'ids stay unique across the whole record'); assert.equal(s.counters[0].name.length, LIMITS.counter); assert.equal(s.counters[1].name, ''); assert.equal(cleanState({ counters: [] }), null); assert.deepEqual(cleanState(structuredClone(s)), s, 'cleaning twice changes nothing');
});
