// Run: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/dates.js';
import * as S from '../js/store.js';

const set = (habits, days = {}) => S.replaceState(S.clean({ v: 1, habits, days }));

test('dates', () => {
  for (const d of ['2024-02-29', '2026-12-31', '2027-01-01']) assert.equal(D.fromNum(D.toNum(d)), d);
  assert.equal(D.isDate('2027-02-30'), false);
  assert.equal(D.fromNum(D.weekStart(D.weekOf(D.toNum('2027-01-01')))), '2026-12-28'); // Monday
  assert.equal(D.weekOf(D.toNum('2027-01-03')) + 1, D.weekOf(D.toNum('2027-01-04')));
  assert.equal(D.fromNum(D.monthStart(D.monthOf('2026-12-31') + 1)), '2027-01-01');
  assert.equal(D.relativeName('2026-12-31', '2027-01-01'), 'Yesterday');
});

test('streaks', () => {
  const done = (...ds) => Object.fromEntries(ds.map((d) => [d, { h: ['a'] }]));
  set([{ id: 'a', name: 'Read', from: '2026-12-20' }], done('2026-12-21', '2026-12-22', '2026-12-23', '2026-12-30', '2026-12-31'));
  const [h] = S.state.habits;
  assert.equal(S.streak(h, '2027-01-01'), 2); // today not ticked yet
  assert.equal(S.streak(h, '2027-01-02'), 0);
  assert.equal(S.streak(h, '2026-12-23'), 3);
  assert.equal(S.bestStreak(h, '2027-01-01'), 3);
});

test('a removed habit stays in past days only', () => {
  set([{ id: 'a', name: 'Read', from: '2026-12-20', to: '2026-12-25' }], { '2026-12-24': { h: ['a'] } });
  assert.equal(S.progress('2026-12-19'), null);
  assert.equal(S.progress('2026-12-24'), 1);
  assert.equal(S.progress('2026-12-25'), null);
});

test('backups survive a round trip and bad files are refused', () => {
  set([{ id: 'a', name: 'Read', from: '2026-12-20' }], { '2026-12-24': { h: ['a'], t: [{ id: 't', text: 'x', done: true }], m: [{ id: 'm', title: 'Call', time: '09:30', notes: 'n' }], j: 'hi' } });
  assert.deepEqual(S.clean(JSON.parse(JSON.stringify(S.state))), S.state);
  for (const bad of [null, [], {}, { v: 2, habits: [], days: {} }, { v: 1, tx: [] }]) assert.throws(() => S.clean(bad));
  assert.deepEqual(S.clean({ v: 1, habits: [null, { name: 3 }], days: { nope: {}, '2027-01-01': { t: 'x' } } }).habits, []);
});

test('search covers journal, meetings and to-dos, newest first', () => {
  set([], { '2026-12-01': { j: 'Budget talk' }, '2026-12-05': { m: [{ title: 'Budget', notes: '' }], t: [{ text: 'send budget' }] } });
  assert.deepEqual(S.search('BUDGET').map((r) => r.kind), ['Meeting', 'To-do', 'Journal']);
  assert.equal(S.search('  ').length, 0);
});

test('performance: today waits until it is finished, and averages and habit totals agree', () => {
  const hs = [{ id: 'a', name: 'A', from: '2026-12-29' }, { id: 'b', name: 'B', from: '2026-12-31' }];
  const days = { '2026-12-29': { h: ['a'] }, '2026-12-31': { h: ['a'], j: 'x', t: [{ text: '1', done: true }, { text: '2' }] }, '2027-01-01': { h: ['a'] } };
  set(hs, days);
  let p = S.performance('week', '2027-01-01');
  assert.equal(p.bars.length, 7);
  assert.deepEqual(p.bars.map((b) => b.value), [null, null, null, 1, 0, 0.5, 0.5]);
  assert.equal(p.average, 0.5); // 29, 30, 31 December
  assert.equal(p.previous, null);
  assert.deepEqual(p.habits.map((h) => [h.done, h.total]), [[2, 3], [0, 1]]);
  assert.deepEqual([p.todos, p.journal], [{ done: 1, total: 2 }, 1]);
  set(hs, { ...days, '2027-01-01': { h: ['a', 'b'] } });
  p = S.performance('week', '2027-01-01');
  assert.equal(p.average, 2.5 / 4);
  assert.equal(S.performance('half', '2027-01-01').bars.length, 26);
  assert.equal(S.performance('half', '2027-01-01').average, 2.5 / 4);
  set([{ id: 'a', name: 'A', from: '2026-12-01' }], {});
  assert.equal(S.performance('week', '2027-01-01').previous, 0);
  set([{ id: 'a', name: 'A', from: '2027-01-01' }], {});
  assert.equal(S.performance('week', '2027-01-01').average, 0); // first day
});

test('colour levels', () => {
  assert.deepEqual([null, 0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map(S.level), [0, 0, 1, 1, 2, 3, 3, 4]);
});

test('classes repeat on their weekdays, within their dates, in time order', () => {
  const c = (o) => ({ name: 'X', room: '', start: '09:00', end: '10:00', from: '2027-01-01', ...o });
  S.replaceState(S.clean({ v: 1, habits: [], days: {}, name: 'Sam', classes: [
    c({ id: 'late', days: [4], start: '13:00', end: '14:00' }), c({ id: 'early', days: [0, 4], to: '2027-01-09' }), c({ id: 'bad', days: [1], start: '25:00' }),
  ] }));
  const ids = (d) => S.classesOn(d).map((x) => x.id);
  assert.deepEqual(ids('2027-01-01'), ['early', 'late']); // Friday
  assert.deepEqual(ids('2027-01-04'), ['early']);
  assert.deepEqual(ids('2027-01-15'), ['late']);
  assert.deepEqual(ids('2026-12-25'), []);
  assert.equal(S.state.classes.length, 2);
  assert.deepEqual(S.timetable(4, '2027-01-09').map((x) => x.id), ['late']);
  assert.deepEqual(S.clean(JSON.parse(JSON.stringify(S.state))), S.state);
});

test('habits that repeat on some days', () => {
  const from = '2027-01-01'; // Friday
  const done = (...ds) => Object.fromEntries(ds.map((d) => [d, { h: ['e', 'w'] }]));
  set([{ id: 'e', name: 'E', from, rules: [{ from, kind: 'every', every: 4, start: from }] }, { id: 'w', name: 'W', from, rules: [{ from, kind: 'days', days: [0] }] },
    { id: 'x', name: 'X', from: '2027-02-01', rules: [{ from, kind: 'every', every: 0, start: from }, { from, kind: 'days', days: [] }] }], done('2027-01-01', '2027-01-04', '2027-01-05', '2027-01-11'));
  const [e, w, x] = S.state.habits;
  const due = (h) => Array.from({ length: 14 }, (_, i) => D.fromNum(D.toNum(from) + i)).filter((d) => S.isDue(h, d)).map((d) => d.slice(8));
  assert.deepEqual(due(e), ['01', '05', '09', '13']);
  assert.deepEqual(due(w), ['04', '11']);
  assert.deepEqual(x.rules, []); // broken rules fall back to every day
  assert.equal(S.streak(e, '2027-01-08'), 2); // days off don't break it
  assert.equal(S.streak(e, '2027-01-09'), 2); // due today, not ticked yet
  assert.equal(S.streak(e, '2027-01-10'), 0); // missed the 9th
  assert.equal(S.bestStreak(e, '2027-01-12'), 2);
  assert.equal(S.streak(w, '2027-01-12'), 2);
  assert.equal(S.progress('2027-01-02'), null);
  assert.equal(S.nextDue(e, '2027-01-06'), '2027-01-09');
  const p = S.performance('week', '2027-01-07');
  assert.deepEqual(p.habits.map((h) => [h.done, h.total]), [[2, 2], [1, 1]]);
  assert.equal(p.average, 1);
  assert.deepEqual(S.clean(JSON.parse(JSON.stringify(S.state))), S.state);
});

test('changing how often a habit repeats leaves past days alone', () => {
  const now = D.today(), ago = (n) => D.fromNum(D.toNum(now) - n);
  set([{ id: 'a', name: 'A', from: ago(10) }]);
  const [h] = S.state.habits;
  S.setRule(h, { kind: 'daily' });
  assert.deepEqual(h.rules, []);
  S.setRule(h, { kind: 'every', every: 3, start: now });
  S.setRule(h, { kind: 'every', every: 4, start: now });
  assert.equal(h.rules.length, 1);
  assert.ok(S.isDue(h, ago(1)) && S.isDue(h, ago(2)) && S.isDue(h, now));
  assert.ok(!S.isDue(h, ago(-1)) && !S.isDue(h, ago(-3)) && S.isDue(h, ago(-4)));
  S.setRule(h, { kind: 'daily' });
  assert.ok(S.isDue(h, ago(-1)));
});
