import * as D from './dates.js';
import * as S from './store.js';
import { describeRule, repeatPicker } from './repeat.js';
import { $, esc, icon, openSheet, closeSheet, toast } from './ui.js';

const KINDS = { todo: 'To-do', meeting: 'Meeting', habit: 'Habit' };
const freshDraft = () => ({ todo: '', habit: '', title: '', time: null, notes: '' });
let draft = freshDraft(); // kept if you close the sheet by accident

const meetingFields = (m) => `
  <div class="pair"><label class="field grow"><span>Title</span><input name="title" value="${esc(m.title)}" autocomplete="off" maxlength="200"></label>
  <label class="field"><span>Time</span><input name="time" type="time" value="${esc(m.time)}"></label></div>
  <label class="field fill"><span>Notes</span><textarea name="notes">${esc(m.notes)}</textarea></label>`;

export function addSheet(ctx, kind = 'todo') {
  const date = ctx.date();
  const on = D.relativeName(date, ctx.today());
  const sheet = openSheet({
    title: 'Add', action: 'Save', onAction: () => submit(),
    body: `<div class="kinds" role="radiogroup" aria-label="What to add">${Object.entries(KINDS).map(([k, v]) => `<button type="button" role="radio" class="pill" data-kind="${k}">${v}</button>`).join('')}</div>
      <form novalidate></form>`,
  });
  const form = $('form', sheet.root);
  let repeat = null;

  function pick(k) {
    kind = k;
    sheet.root.querySelectorAll('[data-kind]').forEach((b) => {
      b.setAttribute('aria-checked', b.dataset.kind === k);
      b.classList.toggle('filled', b.dataset.kind === k);
      b.classList.toggle('outline', b.dataset.kind !== k);
    });
    const where = on === 'Today' || on === 'Tomorrow' || on === 'Yesterday' ? on.toLowerCase() : D.longDate(D.toNum(date));
    form.innerHTML = {
      todo: `<label class="field"><span>To-do for ${where}</span><input name="todo" value="${esc(draft.todo)}" autocomplete="off" enterkeyhint="done" maxlength="300"></label>`,
      meeting: `${meetingFields({ ...draft, time: draft.time ?? (date === ctx.today() ? D.nowTime() : '') })}<p class="quiet">This note goes on ${where}.</p>`,
      habit: `<label class="field"><span>Habit</span><input name="habit" value="${esc(draft.habit)}" autocomplete="off" enterkeyhint="done" maxlength="80"></label><div class="repeat"></div>`,
    }[k] + '<p class="error" role="alert"></p><button hidden></button>';
    repeat = k === 'habit' ? repeatPicker($('.repeat', form), S.DAILY, ctx.today()) : null;
    sheet.root.classList.toggle('tall', k === 'meeting');
    form.querySelector('input').focus({ preventScroll: true });
  }

  function submit() {
    const main = form.querySelector('input');
    const text = main.value.trim();
    if (!text) { $('.error', form).textContent = kind === 'meeting' ? 'Give the meeting a title.' : `Type the ${kind === 'habit' ? 'habit' : 'to-do'} first.`; main.focus(); return; }
    if (kind === 'todo') { S.editDay(date).t.push({ id: S.uid(), text, done: false }); draft.todo = ''; }
    if (repeat?.problem()) { $('.error', form).textContent = repeat.problem(); return; }
    if (kind === 'habit') { S.addHabit(text, repeat.rule()); draft.habit = ''; }
    if (kind === 'meeting') {
      S.editDay(date).m.push({ id: S.uid(), title: text, time: form.elements.time.value, notes: form.elements.notes.value });
      Object.assign(draft, { title: '', time: null, notes: '' });
    }
    S.save();
    sheet.close();
    ctx.refresh();
  }
  form.addEventListener('input', (e) => { draft[e.target.name] = e.target.value; $('.error', form).textContent = ''; });
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  sheet.root.addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) pick(b.dataset.kind); });
  pick(kind);
}

// Removes an item from a day's list, with undo.
function removeItem(ctx, date, key, id, message) {
  const items = S.editDay(date)[key];
  const at = items.findIndex((x) => x.id === id);
  const [item] = items.splice(at, 1);
  S.save();
  ctx.refresh();
  toast(message, () => { S.editDay(date)[key].splice(at, 0, item); S.save(); ctx.refresh(); });
}

export function todoSheet(ctx, date, id) {
  const t = S.day(date).t.find((x) => x.id === id);
  let removed = false;
  const commit = () => { const v = $('input', sheet.root).value.trim(); if (v && !removed) t.text = v; S.save(); ctx.refresh(); };
  const sheet = openSheet({
    title: 'Edit to-do', action: 'Done', onAction: () => sheet.close(), onClose: commit,
    body: `<form><label class="field"><span>To-do</span><input value="${esc(t.text)}" autocomplete="off" enterkeyhint="done" maxlength="300"></label></form>
      <button type="button" class="pill danger wide">Delete to-do</button>`,
  });
  $('form', sheet.root).addEventListener('submit', (e) => { e.preventDefault(); sheet.close(); });
  $('.danger', sheet.root).addEventListener('click', () => { removed = true; sheet.close(); removeItem(ctx, date, 't', id, 'To-do deleted'); });
}

export function meetingSheet(ctx, date, id) {
  const m = S.day(date).m.find((x) => x.id === id);
  let timer;
  const sheet = openSheet({
    title: 'Meeting note', action: 'Done', className: 'tall', onAction: () => sheet.close(),
    onClose: () => { clearTimeout(timer); S.save(); ctx.refresh(); },
    body: `<form>${meetingFields(m)}</form><button type="button" class="pill danger wide">Delete meeting note</button>`,
  });
  const form = $('form', sheet.root);
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', (e) => {
    const { name, value } = e.target;
    if (name === 'title' && !value.trim()) return; // keeps the last title instead of a blank one
    m[name] = value;
    clearTimeout(timer);
    timer = setTimeout(S.save, 300);
  });
  $('.danger', sheet.root).addEventListener('click', () => { sheet.close(); removeItem(ctx, date, 'm', id, 'Meeting note deleted'); });
}

export function habitsSheet(ctx) {
  const now = ctx.today(), habits = S.activeHabits(now);
  const next = (h) => { const d = S.nextDue(h, now); return d && S.ruleOn(h, now).kind !== 'daily' ? ` • Next: ${d === now ? 'today' : D.shortDate(D.toNum(d)).replace(/ \d{4}$/, '')}` : ''; };
  const sheet = openSheet({
    title: 'Habits', action: 'Done', onAction: () => sheet.close(), onClose: ctx.refresh,
    body: '<div class="habit-edit"></div><button type="button" class="pill outline wide" data-new></button><p class="quiet">Tap a habit to rename it, change how often it repeats, or remove it.</p>',
  });
  $('[data-new]', sheet.root).innerHTML = `${icon('plus')}Add a habit`;
  const box = $('.habit-edit', sheet.root);
  const draw = () => {
    box.innerHTML = habits.map((h, i) => `<div class="card">
      <button type="button" class="habit-open" data-id="${esc(h.id)}"><strong>${esc(h.name)}</strong><small>${describeRule(S.ruleOn(h, now))}${next(h)}</small></button>
      <button type="button" class="round" data-up="${i}" aria-label="Move ${esc(h.name)} up" ${i ? '' : 'disabled'}>${icon('up')}</button></div>`).join('');
  };
  draw();
  sheet.root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id], [data-new], [data-up]');
    if (!b) return;
    if (!b.dataset.up) { habitSheet(ctx, b.dataset.id); return; }
    const i = Number(b.dataset.up), all = S.state.habits, [h] = habits.splice(i, 1);
    all.splice(all.indexOf(h), 1);
    all.splice(all.indexOf(habits[i - 1]), 0, h);
    habits.splice(i - 1, 0, h);
    S.save();
    draw();
  });
}

// Add or edit one habit, then go back to the list.
function habitSheet(ctx, id) {
  const h = S.state.habits.find((x) => x.id === id);
  const leave = () => { sheet.close(); ctx.refresh(); habitsSheet(ctx); };
  const sheet = openSheet({
    title: h ? 'Edit habit' : 'Add a habit', action: 'Save', onAction: () => submit(),
    body: `<form novalidate><label class="field"><span>Habit</span><input name="habit" value="${esc(h?.name || '')}" autocomplete="off" enterkeyhint="done" maxlength="80"></label>
      <div class="repeat"></div><p class="error" role="alert"></p><button hidden></button></form>
      ${h ? '<button type="button" class="pill danger wide">Remove habit</button><p class="quiet">Removing a habit keeps its past days in your history.</p>' : ''}`,
  });
  const form = $('form', sheet.root);
  const repeat = repeatPicker($('.repeat', form), h ? S.ruleOn(h, ctx.today()) : S.DAILY, ctx.today());
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  function submit() {
    const name = form.elements.habit.value.trim();
    const problem = name ? repeat.problem() : 'Type the habit first.';
    $('.error', form).textContent = problem;
    if (problem) return;
    if (h) { h.name = name; S.setRule(h, repeat.rule()); S.save(); } else S.addHabit(name, repeat.rule());
    leave();
  }
  $('.danger', sheet.root)?.addEventListener('click', () => {
    S.removeHabit(h.id);
    leave();
    toast(`${h.name} removed`, () => { h.to = null; S.save(); closeSheet(); ctx.refresh(); });
  });
  if (!h) form.elements.habit.focus({ preventScroll: true });
}

// The weekly timetable. Tap a class to change it.
export function scheduleSheet(ctx) {
  const week = Array.from({ length: 7 }, (_, d) => [d, S.timetable(d, ctx.today())]).filter(([, c]) => c.length);
  const sheet = openSheet({
    title: 'Class schedule', action: 'Done', onAction: () => sheet.close(), onClose: ctx.refresh,
    body: `${week.length ? week.map(([d, classes]) => `<section><h3>${D.weekdayLong(D.weekStart(0) + d)}</h3><div class="card">${classes.map((c) => `
        <button type="button" class="class" data-id="${esc(c.id)}"><span class="time">${c.start}<small>${c.end}</small></span>
          <span class="text"><strong>${esc(c.name)}</strong>${c.room ? `<small>${esc(c.room)}</small>` : ''}</span><span class="go">${icon('right')}</span></button>`).join('')}</div></section>`).join('')
      : '<p class="quiet">Add each class once. It then shows every week on its days.</p>'}
      <button type="button" class="pill ${week.length ? 'outline' : 'filled'} wide" data-new>${icon('plus')}Add a class</button>`,
  });
  sheet.root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id], [data-new]');
    if (b) classSheet(ctx, b.dataset.id, true);
  });
}

// `back` returns to the timetable afterwards.
export function classSheet(ctx, id, back = false) {
  const old = S.state.classes.find((c) => c.id === id);
  const c = old || { name: '', room: '', days: [], start: '09:00', end: '10:00', to: null };
  const leave = () => { sheet.close(); ctx.refresh(); if (back) scheduleSheet(ctx); };
  const sheet = openSheet({
    title: old ? 'Edit class' : 'Add a class', action: 'Save', onAction: () => submit(),
    body: `<form novalidate>
      <label class="field"><span>Class</span><input name="name" value="${esc(c.name)}" autocomplete="off" maxlength="80"></label>
      <label class="field"><span>Room (optional)</span><input name="room" value="${esc(c.room)}" autocomplete="off" maxlength="80"></label>
      <fieldset class="field"><legend>Every</legend><div class="weekdays">${Array.from({ length: 7 }, (_, d) => { const n = D.weekStart(0) + d; return `<button type="button" aria-pressed="${c.days.includes(d)}" data-day="${d}" aria-label="${D.weekdayLong(n)}">${D.weekday(n)}</button>`; }).join('')}</div></fieldset>
      <div class="pair even"><label class="field"><span>Starts</span><input name="start" type="time" value="${c.start}"></label><label class="field"><span>Ends</span><input name="end" type="time" value="${c.end}"></label></div>
      <label class="field"><span>Last day of class (optional)</span><input name="last" type="date" value="${c.to ? D.fromNum(D.toNum(c.to) - 1) : ''}"></label>
      <p class="quiet">If a class has a different time on another day, add it again for that day.</p>
      <p class="error" role="alert"></p><button hidden></button></form>
      ${old ? '<button type="button" class="pill danger wide">Remove class</button>' : ''}`,
  });
  const form = $('form', sheet.root), f = form.elements;
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  form.addEventListener('click', (e) => { const b = e.target.closest('[data-day]'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); });
  function submit() {
    const name = f.name.value.trim(), start = f.start.value, end = f.end.value, last = f.last.value;
    const days = [...form.querySelectorAll('[aria-pressed=true]')].map((b) => Number(b.dataset.day));
    const problem = !name ? 'Type the class name.' : !days.length ? 'Choose at least one day.' : !start || !end ? 'Set a start and end time.'
      : end <= start ? 'The class has to end after it starts.' : last && last < (old?.from || ctx.today()) ? 'The last day is before the class begins.' : '';
    $('.error', form).textContent = problem;
    if (problem) return;
    const next = { name, room: f.room.value.trim(), days, start, end, to: last ? D.fromNum(D.toNum(last) + 1) : null };
    if (old) Object.assign(old, next); else S.state.classes.push({ id: S.uid(), from: ctx.today(), ...next });
    S.save();
    leave();
  }
  $('.danger', sheet.root)?.addEventListener('click', () => {
    const before = old.to;
    old.to = ctx.today();
    S.save();
    leave();
    toast(`${old.name} removed`, () => { old.to = before; S.save(); closeSheet(); ctx.refresh(); });
  });
  if (!old) f.name.focus({ preventScroll: true });
}

export function profileSheet(ctx) {
  const save = () => { S.state.name = $('input', sheet.root).value.trim(); S.save(); sheet.close(); };
  const sheet = openSheet({
    title: 'Your profile', action: 'Save', onAction: () => save(), onClose: ctx.refresh,
    body: `<form><label class="field"><span>Your name</span><input name="name" value="${esc(S.state.name)}" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" maxlength="40"></label><button hidden></button></form>
      <p class="quiet">Your name shows at the top of today's page. It stays on this device.</p>`,
  });
  $('form', sheet.root).addEventListener('submit', (e) => { e.preventDefault(); save(); });
  $('input', sheet.root).focus({ preventScroll: true });
}

export function settingsSheet(ctx) {
  const last = S.state.lastBackup;
  const sheet = openSheet({
    title: 'Settings', onClose: ctx.refresh,
    body: `<button type="button" class="card row" data-go="profile"><span class="text"><strong>${esc(S.state.name || 'Add your name')}</strong><small>Your profile</small></span><span class="go">${icon('right')}</span></button>
      <button type="button" class="card row" data-go="schedule"><span class="text"><strong>Class schedule</strong><small>Your weekly timetable</small></span><span class="go">${icon('right')}</span></button>
      <button type="button" class="card row" data-go="habits"><span class="text"><strong>Habits</strong><small>Add, edit, reorder or set how often</small></span><span class="go">${icon('right')}</span></button>
      <h3>Backup</h3>
      <p class="quiet">Everything is stored only on this device. Deleting the app from your Home Screen deletes it too, so save a backup to iCloud Drive now and then.</p>
      <p class="quiet">Last backup: ${last ? D.shortDate(D.toNum(last)) : 'never'}</p>
      <button type="button" class="pill filled wide" data-go="save">Save a backup file</button>
      <button type="button" class="pill outline wide" data-go="restore">Restore from a backup</button>
      <input type="file" accept=".json,application/json" hidden>
      <p class="error" role="alert"></p>`,
  });
  const file = $('input[type=file]', sheet.root), error = $('.error', sheet.root);
  const go = {
    profile: () => profileSheet(ctx),
    schedule: () => scheduleSheet(ctx),
    habits: () => habitsSheet(ctx),
    restore: () => file.click(),
    save: async () => {
      try {
        if (!(await saveBackup(ctx.today()))) return;
      } catch (e) { console.error(e); error.textContent = 'The backup could not be saved. Try again.'; return; }
      S.state.lastBackup = ctx.today();
      S.save();
      sheet.close();
      toast('Backup saved');
    },
  };
  sheet.root.addEventListener('click', (e) => go[e.target.closest('[data-go]')?.dataset.go]?.());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    let next;
    try { next = S.clean(JSON.parse(await f.text())); } catch { error.textContent = 'That file is not a Daybook backup.'; return; }
    const n = Object.keys(next.days).length;
    if (!confirm(`Replace everything in the app with this backup? It has ${next.habits.length} habits and ${n} ${n === 1 ? 'day' : 'days'} of entries.`)) return;
    const before = S.state;
    S.replaceState(next);
    sheet.close();
    ctx.refresh();
    toast('Backup restored', () => { S.replaceState(before); ctx.refresh(); });
  });
}

// Resolves to false when you cancel the share sheet.
async function saveBackup(date) {
  const name = `daybook-${date}.json`;
  const file = new File([JSON.stringify({ ...S.state, lastBackup: date }, null, 1)], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; throw e; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
