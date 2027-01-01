// All data is one object saved in this device's localStorage.
//   habits: [{ id, name, from, to, rules }]   `to` is the first day the habit no longer shows
//     rules: how it repeats, oldest first. Each applies from its `from` date, so a change never rewrites past days.
//       { from, kind: 'daily' } | { from, kind: 'days', days: [0-6, Monday first] } | { from, kind: 'every', every: 4, start }
//       No rules means every day.
//   classes: [{ id, name, room, days: [0-6, Monday first], start, end, from, to }]   repeat every week
//   days:   { 'YYYY-MM-DD': { h: [habit ids done], t: [to-dos], m: [meeting notes], j: 'journal' } }
import { today, toNum, fromNum, isDate, dayOfWeek } from './dates.js';

export const DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
// Every site on the same github.io address shares storage, so the key names the app.
const KEY = DEMO ? 'daybook/demo-4' : 'daybook/v1';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const empty = () => ({ v: 1, name: '', classes: [], habits: [], days: {}, lastBackup: null, hintClosed: false });
const str = (x, fallback = '') => (typeof x === 'string' ? x : fallback);
const list = (x) => (Array.isArray(x) ? x.filter((i) => i && typeof i === 'object') : []);

const isTime = (x) => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);

function cleanRule(r) {
  if (!isDate(r.from)) return null;
  if (r.kind === 'daily') return { from: r.from, kind: 'daily' };
  if (r.kind === 'days' && Array.isArray(r.days)) {
    const days = r.days.filter((d) => Number.isInteger(d) && d >= 0 && d < 7);
    return days.length ? { from: r.from, kind: 'days', days } : null;
  }
  if (r.kind === 'every' && Number.isInteger(r.every) && r.every > 0 && isDate(r.start)) return { from: r.from, kind: 'every', every: r.every, start: r.start };
  return null;
}

// Reads saved data or a backup file, keeping only what the app understands.
export function clean(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.habits) || !raw.days || typeof raw.days !== 'object') {
    throw new Error('Not a Daybook backup');
  }
  const out = empty();
  out.lastBackup = isDate(raw.lastBackup) ? raw.lastBackup : null;
  out.hintClosed = raw.hintClosed === true;
  out.name = str(raw.name);
  out.classes = list(raw.classes).filter((c) => str(c.name) && isTime(c.start) && isTime(c.end) && isDate(c.from) && Array.isArray(c.days))
    .map((c) => ({ id: str(c.id) || uid(), name: c.name, room: str(c.room), days: c.days.filter((d) => Number.isInteger(d) && d >= 0 && d < 7), start: c.start, end: c.end, from: c.from, to: isDate(c.to) ? c.to : null }));
  out.habits = list(raw.habits).filter((h) => str(h.name) && isDate(h.from))
    .map((h) => ({ id: str(h.id) || uid(), name: h.name, from: h.from, to: isDate(h.to) ? h.to : null, rules: list(h.rules).map(cleanRule).filter(Boolean) }));
  for (const [date, d] of Object.entries(raw.days)) {
    if (!isDate(date) || !d || typeof d !== 'object') continue;
    out.days[date] = {
      h: Array.isArray(d.h) ? d.h.filter((id) => typeof id === 'string') : [],
      t: list(d.t).map((t) => ({ id: str(t.id) || uid(), text: str(t.text), done: t.done === true })),
      m: list(d.m).map((m) => ({ id: str(m.id) || uid(), title: str(m.title), time: /^\d{2}:\d{2}$/.test(m.time) ? m.time : '', notes: str(m.notes) })),
      j: str(d.j),
    };
  }
  return out;
}

export let state = empty();
// If saved data exists but can't be read, a copy is kept before anything can overwrite it.
function load() {
  if (typeof localStorage === 'undefined') return;
  const raw = localStorage.getItem(KEY);
  if (!raw) return;
  try { state = clean(JSON.parse(raw)); } catch (e) {
    console.error('Could not read saved data', e);
    localStorage.setItem(`${KEY}/unreadable`, raw);
  }
}
load();

export function replaceState(next) { state = next; return save(); }

export function save() {
  if (typeof localStorage === 'undefined') return true;
  const days = Object.fromEntries(Object.entries(state.days).filter(([, d]) => d.h.length || d.t.length || d.m.length || d.j));
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, days }));
    return true;
  } catch (e) {
    console.error(e);
    document.dispatchEvent(new CustomEvent('save-failed'));
    return false;
  }
}

const blank = () => ({ h: [], t: [], m: [], j: '' });
export const day = (date) => state.days[date] || blank();
export const editDay = (date) => (state.days[date] ||= blank());

// Habits
export const DAILY = { kind: 'daily' };
export const ruleOn = (h, date) => h.rules.findLast((r) => r.from <= date) || DAILY;
export function isDue(h, date) {
  const r = ruleOn(h, date), n = toNum(date);
  if (r.kind === 'days') return r.days.includes(dayOfWeek(n));
  if (r.kind === 'every') return date >= r.start && (n - toNum(r.start)) % r.every === 0;
  return true;
}
// Every habit you have on a date, and the ones due that day.
export const activeHabits = (date) => state.habits.filter((h) => h.from <= date && (!h.to || date < h.to));
export const habitsOn = (date) => activeHabits(date).filter((h) => isDue(h, date));
export function nextDue(h, date = today()) {
  for (let n = toNum(date), i = 0; i < 400; i++) if (isDue(h, fromNum(n + i))) return fromNum(n + i);
  return null;
}
// `rule` has no date: it starts today.
export function setRule(h, rule) {
  const now = today(), { from, ...current } = ruleOn(h, now);
  if (JSON.stringify(current) === JSON.stringify(rule)) return;
  h.rules = [...h.rules.filter((r) => r.from < now), { from: now, ...rule }];
}
export const isDone = (id, date) => day(date).h.includes(id);
export function toggleHabit(id, date) {
  const d = editDay(date);
  const was = d.h.includes(id);
  d.h = was ? d.h.filter((x) => x !== id) : [...d.h, id];
  save();
  return !was;
}
export function addHabit(name, rule = DAILY) {
  const h = { id: uid(), name, from: today(), to: null, rules: [] };
  setRule(h, rule);
  state.habits.push(h);
  save();
}
export function removeHabit(id) { state.habits.find((h) => h.id === id).to = today(); save(); }

// Classes
const byTime = (a, b) => a.start.localeCompare(b.start);
export const classesOn = (date) => state.classes
  .filter((c) => c.from <= date && (!c.to || date < c.to) && c.days.includes(dayOfWeek(toNum(date)))).sort(byTime);
// The timetable: classes that haven't ended, for one weekday.
export const timetable = (weekday, now = today()) => state.classes.filter((c) => (!c.to || now < c.to) && c.days.includes(weekday)).sort(byTime);

// Share of the day's habits that are done, 0 to 1. Null when none were due.
export function progress(date) {
  const habits = habitsOn(date);
  return habits.length ? habits.filter((h) => isDone(h.id, date)).length / habits.length : null;
}

// Colour step for a day, 0 to 4. Only a day with everything done gets the brightest.
export const level = (share) => (!share ? 0 : share === 1 ? 4 : Math.min(3, Math.ceil(share * 4)));

// Times in a row up to `date`, counting only days it was due. A day that isn't ticked yet doesn't break the streak until it is over.
export function streak(habit, date = today()) {
  let n = toNum(date);
  if (!isDone(habit.id, date)) n--;
  const first = toNum(habit.from);
  let count = 0;
  for (; n >= first; n--) {
    const d = fromNum(n);
    if (!isDue(habit, d)) continue;
    if (!isDone(habit.id, d)) break;
    count++;
  }
  return count;
}
export function bestStreak(habit, now = today()) {
  let best = 0, run = 0;
  for (let n = toNum(habit.from); n <= toNum(now); n++) {
    if (!isDue(habit, fromNum(n))) continue;
    run = isDone(habit.id, fromNum(n)) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export const sortMeetings = (m) => [...m].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));

export function search(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out = [];
  for (const date of Object.keys(state.days).sort().reverse()) {
    const d = state.days[date];
    const add = (kind, text, title = '') => { if (`${title}\n${text}`.toLowerCase().includes(q)) out.push({ date, kind, title, text }); };
    add('Journal', d.j);
    sortMeetings(d.m).forEach((m) => add('Meeting', m.notes, m.title));
    d.t.forEach((t) => add('To-do', t.text));
  }
  return out;
}

// Numbers for the Progress graphs, over the last `span` days including today.
// Today counts towards averages once all its habits are done or the day is over, so a morning doesn't look like a bad day.
export const RANGES = { week: { span: 7, step: 1 }, month: { span: 30, step: 1 }, half: { span: 182, step: 7 } };
const average = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function performance(range, now = today()) {
  const { span, step } = RANGES[range];
  const end = toNum(now), start = end - span + 1;
  const dates = Array.from({ length: span }, (_, i) => fromNum(start + i));
  const withHabits = dates.filter((d) => progress(d) !== null);
  const finished = withHabits.filter((d) => d !== now || progress(d) === 1);
  const counted = finished.length ? finished : withHabits;

  const bars = [];
  for (let i = 0; i < span; i += step) {
    const part = dates.slice(i, i + step);
    const habits = step === 1 ? habitsOn(part[0]) : [];
    bars.push({
      from: part[0],
      to: part[part.length - 1],
      value: average(part.filter((d) => step === 1 || counted.includes(d)).map(progress).filter((p) => p !== null)),
      done: habits.filter((h) => isDone(h.id, part[0])).length,
      total: habits.length,
    });
  }

  // Only compared when you already had habits for the whole earlier period.
  const earlier = Array.from({ length: span }, (_, i) => fromNum(start - span + i));
  const before = earlier.map(progress).filter((p) => p !== null);
  const todos = dates.flatMap((d) => day(d).t);
  return {
    bars,
    average: average(counted.map(progress)),
    previous: activeHabits(earlier[0]).length ? average(before) : null,
    habits: activeHabits(now).map((h) => {
      const active = counted.filter((d) => h.from <= d && isDue(h, d));
      return { habit: h, done: active.filter((d) => isDone(h.id, d)).length, total: active.length };
    }),
    todos: { done: todos.filter((t) => t.done).length, total: todos.length },
    journal: dates.filter((d) => day(d).j.trim()).length,
  };
}
