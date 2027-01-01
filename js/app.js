import * as D from './dates.js';
import * as S from './store.js';
import { Pager } from './motion.js';
import { $, esc, icon, toast, autogrow } from './ui.js';
import { renderGraphs } from './graphs.js';
import { describeRule } from './repeat.js';
import { addSheet, habitsSheet, todoSheet, meetingSheet, settingsSheet, profileSheet, scheduleSheet, classSheet } from './sheets.js';

if (S.DEMO && !S.state.habits.length) S.replaceState((await import('./demo.js')).sample());

let now = D.today();
let selected = now;
let view = 'day';
let month = null;
const dayNum = () => D.toNum(selected);

// ---------- Day page ----------

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function habitNote(h, date) {
  const n = S.streak(h, date);
  const rule = S.ruleOn(h, date);
  if (rule.kind === 'daily') return n ? `${plural(n, 'day')} in a row` : 'Not started';
  return `${describeRule(rule)}${n ? ` • ${plural(n, 'time')} in a row` : ''}`;
}

function classesHtml(date) {
  const time = D.nowTime();
  return S.classesOn(date).map((c) => {
    const on = date === now && c.start <= time && time < c.end;
    const over = date < now || (date === now && c.end <= time);
    return `<button type="button" class="class ${over ? 'over' : ''}" data-act="class" data-id="${esc(c.id)}"><span class="time">${c.start}<small>${c.end}</small></span>
      <span class="text"><strong>${esc(c.name)}</strong>${c.room ? `<small>${esc(c.room)}</small>` : ''}</span>${on ? '<span class="now">Now</span>' : ''}</button>`;
  }).join('');
}
function renderClasses(node, date) {
  const html = classesHtml(date);
  $('.s-classes', node).hidden = !html;
  $('.l-classes', node).innerHTML = html;
}

function habitsHtml(date) {
  const habits = S.habitsOn(date);
  const future = date > now;
  if (!habits.length) {
    if (S.activeHabits(date).length) return `<p class="quiet">No habits are due ${date === now ? 'today' : 'on this day'}.</p>`;
    if (date < now) return '<p class="quiet">No habits were set up on this day.</p>';
    return `<div class="card empty"><p>Add the habits you want to keep every day.</p>
      <button type="button" class="pill filled" data-act="add-habit">Add a habit</button></div>`;
  }
  return habits.map((h) => {
    const done = S.isDone(h.id, date);
    return `<button type="button" class="card row habit" role="checkbox" aria-checked="${done}" data-act="habit" data-id="${esc(h.id)}" ${future ? 'disabled' : ''}>
      <span class="text"><strong>${esc(h.name)}</strong><small>${future ? 'Opens on the day' : habitNote(h, date)}</small></span>
      <span class="tick">${icon('check')}</span></button>`;
  }).join('');
}

const todosHtml = (date) => S.day(date).t.map((t) => `
  <div class="todo ${t.done ? 'done' : ''}">
    <button type="button" class="tick-hit" role="checkbox" aria-checked="${t.done}" aria-label="${esc(t.text)}" data-act="todo" data-id="${esc(t.id)}"><span class="tick small">${icon('check')}</span></button>
    <button type="button" class="todo-text" data-act="edit-todo" data-id="${esc(t.id)}" aria-label="Edit ${esc(t.text)}"><span>${esc(t.text)}</span></button>
  </div>`).join('');

const meetingsHtml = (date) => S.sortMeetings(S.day(date).m).map((m) => `
  <button type="button" class="card row" data-act="meeting" data-id="${esc(m.id)}">
    <span class="text"><strong>${esc(m.title)}</strong><small>${esc([m.time, m.notes.split('\n').find((l) => l.trim())].filter(Boolean).join(' • ') || 'No notes yet')}</small></span>
    <span class="go">${icon('right')}</span></button>`).join('');

function counts(node, date) {
  const habits = S.habitsOn(date), todos = S.day(date).t;
  $('.n-habits', node).textContent = habits.length ? `${habits.filter((h) => S.isDone(h.id, date)).length} of ${habits.length}` : '';
  $('.n-todos', node).textContent = todos.length ? `${todos.filter((t) => t.done).length} of ${todos.length}` : '';
}

function renderDay(node, num) {
  const date = D.fromNum(num);
  if (!node.dataset.date) {
    node.dataset.date = date;
    node.innerHTML = `
      <button type="button" class="card row add-name" data-act="profile"><span class="avatar">${icon('person')}</span><span class="text"><strong>Add your name</strong></span><span class="go">${icon('right')}</span></button>
      <section class="s-classes"><div class="head"><h2>Classes</h2><button type="button" class="link" data-act="schedule">Timetable</button></div>
        <div class="card l-classes"></div></section>
      <section><div class="head"><h2>Habits</h2><span class="n-habits"></span><button type="button" class="link" data-act="edit-habits">Edit</button></div>
        <div class="list l-habits"></div></section>
      <section><div class="head"><h2>To-do</h2><span class="n-todos"></span></div>
        <div class="card todos"><div class="l-todos"></div>
          <form class="quick"><span class="plus">${icon('plus')}</span><input name="text" aria-label="New to-do" placeholder="Add a to-do" enterkeyhint="done" autocomplete="off" maxlength="300"></form></div></section>
      <section><div class="head"><h2>Meetings</h2></div>
        <div class="list l-meetings"></div>
        <button type="button" class="pill outline wide" data-act="add-meeting">${icon('plus')}Meeting note</button></section>
      <section class="s-journal"><div class="head"><h2>Journal</h2></div>
        <textarea class="card journal" rows="5" aria-label="Journal"></textarea></section>`;
    $('.journal', node).placeholder = date === now ? 'How did today go?' : 'Write about this day';
    $('.s-journal', node).hidden = date > now;
  }
  $('.add-name', node).hidden = !!S.state.name || date !== now;
  renderClasses(node, date);
  $('.l-habits', node).innerHTML = habitsHtml(date);
  $('[data-act="edit-habits"]', node).hidden = !S.activeHabits(date).length;
  $('.l-todos', node).innerHTML = todosHtml(date);
  $('.l-meetings', node).innerHTML = meetingsHtml(date);
  const j = $('.journal', node);
  if (j !== document.activeElement) j.value = S.day(date).j;
  counts(node, date);
  requestAnimationFrame(() => j.isConnected && autogrow(j));
}

// ---------- Week strip ----------

const C = 2 * Math.PI * 17;
function renderWeek(node, w) {
  if (!node.firstChild) {
    node.classList.add('week');
    node.innerHTML = Array.from({ length: 7 }, (_, i) => {
      const n = D.weekStart(w) + i;
      return `<button type="button" data-act="day" data-date="${D.fromNum(n)}" aria-label="${D.longDate(n)}">
        <small>${D.weekday(n)}</small>
        <span class="ring"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle class="arc" cx="20" cy="20" r="17" stroke-dasharray="${C}"/></svg><b>${Number(D.fromNum(n).slice(8))}</b></span></button>`;
    }).join('');
  }
  for (const b of node.children) {
    const share = b.dataset.date > now ? 0 : S.progress(b.dataset.date) || 0;
    const arc = $('.arc', b);
    arc.style.strokeDashoffset = C * (1 - share);
    arc.style.opacity = share ? 1 : 0;
    b.classList.toggle('full', share === 1);
    b.classList.toggle('today', b.dataset.date === now);
    if (b.dataset.date === selected) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current');
  }
}

// ---------- History ----------

function renderMonth(node, m) {
  const first = D.monthStart(m), next = D.monthStart(m + 1);
  const lead = first - D.weekStart(D.weekOf(first));
  let cells = '<i></i>'.repeat(lead);
  for (let n = first; n < next; n++) {
    const date = D.fromNum(n), d = S.day(date), future = date > now;
    const p = future ? null : S.progress(date);
    const notes = d.j || d.m.length;
    const label = `${D.longDate(n)}${p === null ? '' : `, ${Math.round(p * 100)}% of habits`}${notes ? ', has notes' : ''}`;
    cells += `<button type="button" data-act="open-day" data-date="${date}" class="l${S.level(p)}${date === now ? ' today' : ''}${future ? ' future' : ''}" aria-label="${label}">${n - first + 1}${notes ? '<em></em>' : ''}</button>`;
  }
  node.innerHTML = `<div class="grid">${cells}</div>`;
}

function buildHistory() {
  const el = $('#history');
  el.innerHTML = `
    <div class="kinds two" role="radiogroup" aria-label="View">
      <button type="button" role="radio" class="pill" data-act="part" data-part="graphs">Graphs</button>
      <button type="button" role="radio" class="pill" data-act="part" data-part="calendar">Calendar</button></div>
    <div class="graphs"></div>
    <div class="calendar">
    <label class="search">${icon('search')}<input type="search" aria-label="Search" placeholder="Search notes, journal and to-dos" autocomplete="off" enterkeyhint="search"></label>
    <div class="results" hidden></div>
    <div class="browse">
      <div class="month-head"><button type="button" class="round" data-act="prev-month" aria-label="Previous month">${icon('left')}</button>
        <h2 class="month-name" aria-live="polite"></h2><button type="button" class="round" data-act="next-month" aria-label="Next month">${icon('right')}</button></div>
      <div class="grid names" aria-hidden="true">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="months"></div>
      <p class="quiet">Brighter days had more habits done. A dot marks a journal or meeting note.</p>
    </div></div>`;
  const name = (m) => { $('.month-name', el).textContent = D.monthName(D.monthStart(m)); };
  month = new Pager($('.months', el), { index: D.monthOf(selected), render: renderMonth, onChange: name });
  name(month.index);
  showPart('graphs');
  $('input', el).addEventListener('input', renderResults);
  el.addEventListener('scroll', () => { if (document.activeElement?.type === 'search') document.activeElement.blur(); }, { passive: true });
}

function showPart(part) {
  const el = $('#history');
  $('.graphs', el).hidden = part !== 'graphs';
  $('.calendar', el).hidden = part !== 'calendar';
  el.querySelectorAll('[data-part]').forEach((b) => {
    const on = b.dataset.part === part;
    b.setAttribute('aria-checked', on);
    b.classList.toggle('filled', on);
    b.classList.toggle('outline', !on);
  });
  el.scrollTop = 0;
}

function snippet(r, q) {
  const at = Math.max(0, r.text.toLowerCase().indexOf(q));
  const from = Math.max(0, at - 40);
  return `${from ? '…' : ''}${r.text.slice(from, at + 120)}`;
}
function renderResults() {
  const el = $('#history'), q = $('input', el).value.trim().toLowerCase();
  const box = $('.results', el);
  box.hidden = !q;
  $('.browse', el).hidden = !!q;
  if (!q) return;
  const found = S.search(q);
  box.innerHTML = found.length ? `<div class="list">${found.slice(0, 100).map((r) => `
    <button type="button" class="card row" data-act="open-day" data-date="${r.date}"><span class="text"><small>${r.kind} • ${D.shortDate(D.toNum(r.date))}</small>
      <strong>${esc(r.title || snippet(r, q))}</strong>${r.title && r.text ? `<small>${esc(snippet(r, q))}</small>` : ''}</span><span class="go">${icon('right')}</span></button>`).join('')}</div>
      ${found.length > 100 ? '<p class="quiet">Showing the newest 100. Type more to narrow it down.</p>' : ''}`
    : '<p class="quiet">Nothing matches that search.</p>';
}

// ---------- Frame ----------

const days = new Pager($('#day'), { index: dayNum(), render: renderDay, onChange: (n) => { selected = D.fromNum(n); weeks.go(D.weekOf(n)); header(); } });
const weeks = new Pager($('#week'), {
  index: D.weekOf(dayNum()), render: renderWeek,
  // Swiping the strip keeps the same weekday. When the day changed first, the weeks already match.
  onChange: (w) => { const diff = w - D.weekOf(dayNum()); if (diff) days.go(dayNum() + diff * 7); },
});

function header() {
  const history = view === 'history';
  const { name } = S.state, greet = name && selected === now;
  $('#title').textContent = history ? 'Progress' : greet ? `Hi, ${name}` : D.relativeName(selected, now);
  $('#subtitle').textContent = history ? '' : `${greet ? 'Today, ' : ''}${D.longDate(dayNum())}`;
  $('#settings').innerHTML = name ? `<span class="avatar">${esc([...name][0].toUpperCase())}</span>` : icon('settings');
  $('#app').classList.toggle('in-history', history);
  $('#tab-today').classList.toggle('on', !history && selected === now);
  $('#tab-history').classList.toggle('on', history);
  weeks.refresh();
}

function show(next) {
  if (view !== next) {
    view = next;
    const history = next === 'history';
    if (history && !month) { $('#history').hidden = false; buildHistory(); }
    $('#day').hidden = history;
    $('#week').hidden = history;
    $('#history').hidden = !history;
    (history ? $('#history') : $('#day')).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
  }
  refresh();
}

export function refresh() {
  header();
  days.refresh();
  if (view === 'history') { month.refresh(); renderGraphs($('.graphs'), now); renderResults(); }
}

function goTo(date) { days.go(D.toNum(date)); show('day'); }

const ctx = { refresh, date: () => (view === 'history' ? now : selected), today: () => now };

const actions = {
  profile: () => profileSheet(ctx),
  settings: () => settingsSheet(ctx),
  today: () => { if (view === 'day' && selected === now) days.current.scrollTo({ top: 0, behavior: 'smooth' }); goTo(now); },
  history: () => show('history'),
  part: (b) => showPart(b.dataset.part),
  add: () => addSheet(ctx),
  day: (b) => goTo(b.dataset.date),
  'open-day': (b) => goTo(b.dataset.date),
  'add-habit': () => addSheet(ctx, 'habit'),
  'add-meeting': () => addSheet(ctx, 'meeting'),
  schedule: () => scheduleSheet(ctx),
  class: (b) => classSheet(ctx, b.dataset.id),
  'edit-habits': () => habitsSheet(ctx),
  'edit-todo': (b) => todoSheet(ctx, selected, b.dataset.id),
  meeting: (b) => meetingSheet(ctx, selected, b.dataset.id),
  'prev-month': () => month.go(month.index - 1),
  'next-month': () => month.go(month.index + 1),
  habit: (b) => {
    const done = S.toggleHabit(b.dataset.id, selected);
    b.setAttribute('aria-checked', done);
    $('small', b).textContent = habitNote(S.state.habits.find((h) => h.id === b.dataset.id), selected);
    counts(days.current, selected);
    weeks.refresh();
  },
  todo: (b) => {
    const t = S.day(selected).t.find((x) => x.id === b.dataset.id);
    t.done = !t.done;
    S.save();
    b.setAttribute('aria-checked', t.done);
    b.parentElement.classList.toggle('done', t.done);
    counts(days.current, selected);
  },
  'close-hint': () => { S.state.hintClosed = true; S.save(); $('.hint').remove(); },
};
$('#app').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) actions[b.dataset.act](b);
});

$('#day').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = e.target.elements.text;
  const text = input.value.trim();
  if (!text) { input.blur(); return; }
  const { date } = e.target.closest('.page').dataset;
  S.editDay(date).t.push({ id: S.uid(), text, done: false });
  S.save();
  input.value = '';
  const page = e.target.closest('.page');
  $('.l-todos', page).innerHTML = todosHtml(date);
  counts(page, date);
});

let journalTimer;
$('#day').addEventListener('input', (e) => {
  if (!e.target.matches('.journal')) return;
  S.editDay(e.target.closest('.page').dataset.date).j = e.target.value;
  autogrow(e.target);
  clearTimeout(journalTimer);
  journalTimer = setTimeout(S.save, 300);
});
addEventListener('pagehide', S.save);

// A new day can start while the app is open or in the background.
function checkDate() {
  const t = D.today();
  if (t === now) { const p = days.nodes.get(D.toNum(now)); if (p) renderClasses(p, now); return; } // moves the Now label
  const follow = selected === now;
  now = t;
  for (const p of days.nodes.values()) { const d = p.dataset.date; $('.s-journal', p).hidden = d > now; $('.journal', p).placeholder = d === now ? 'How did today go?' : 'Write about this day'; }
  if (follow && !document.activeElement?.matches('input, textarea')) days.go(D.toNum(now));
  refresh();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) S.save(); else checkDate(); });
setInterval(checkDate, 30000);

document.addEventListener('save-failed', () => toast('Could not save. Free up space on this device.'));

// Keep what you are typing above the iPhone keyboard.
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const kb = Math.max(0, Math.round(innerHeight - vv.height));
    const open = kb > 120 && vv.scale === 1;
    document.documentElement.style.setProperty('--kb', open ? `${kb}px` : '0px');
    document.body.classList.toggle('typing', open);
    if (!open) return;
    scrollTo(0, 0);
    requestAnimationFrame(() => document.activeElement?.matches('.quick input') && document.activeElement.scrollIntoView({ block: 'center' }));
  };
  vv.addEventListener('resize', fit);
}
document.addEventListener('touchstart', () => {}, { passive: true }); // turns on :active in Safari

$('#tab-today').innerHTML = `${icon('day')}<span>Today</span>`;
$('#tab-history').innerHTML = `<span>Progress</span>${icon('chart')}`;
$('.add').innerHTML = icon('plus');
refresh();

const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (/iPhone|iPad/.test(navigator.userAgent) && !installed && !S.state.hintClosed) {
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.innerHTML = `<p><strong>Add this to your Home Screen first</strong>Tap Share, then Add to Home Screen. Entries you make here in Safari won't carry over.</p>
    <button type="button" class="round" data-act="close-hint" aria-label="Close">${icon('close')}</button>`;
  $('.top').after(hint);
}
navigator.storage?.persist?.();
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && (!local || location.search.includes('sw'))) navigator.serviceWorker.register('sw.js');
