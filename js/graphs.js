// The Graphs view: overall percentage, a bar per day (or week), and each habit's share of days done.
import * as D from './dates.js';
import * as S from './store.js';
import { $, esc } from './ui.js';

const LABELS = { week: '7 days', month: '30 days', half: '6 months' };
const pct = (x) => `${Math.round(x * 100)}%`;
const dayMonth = (date) => D.shortDate(D.toNum(date)).split(' ').slice(1, 3).join(' ');
let range = 'week';
let picked = null;
let day = null; // square picked in the year grid
const WEEKS = 53;

function axisLabel(bar, i, bars) {
  const n = D.toNum(bar.from);
  if (range === 'week') return D.weekday(n);
  if (range === 'month') return (bars.length - 1 - i) % 7 === 0 && i > 1 ? dayMonth(bar.from) : '';
  const month = D.monthName(n).slice(0, 3);
  return i && month !== D.monthName(D.toNum(bars[i - 1].from)).slice(0, 3) && i < bars.length - 1 ? month : '';
}
const barName = (b, now) => (range === 'half' ? `${dayMonth(b.from)} to ${dayMonth(b.to)}` : b.from === now ? 'Today' : D.shortDate(D.toNum(b.from)));
const barValue = (b) => (b.value === null ? 'None due' : range === 'half' ? `${pct(b.value)} on average` : `${b.done} of ${b.total} habits`);

function summary(p) {
  if (p.previous === null) return `Habits done over the last ${LABELS[range]}`;
  const diff = Math.round(p.average * 100) - Math.round(p.previous * 100);
  const than = `the ${LABELS[range]} before`;
  return diff ? `${diff > 0 ? 'Up' : 'Down'} ${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'point' : 'points'} from ${than}` : `Same as ${than}`;
}

// One square per day for the past year, a column per week, like GitHub's contribution graph.
function yearHtml(now) {
  const last = D.weekOf(D.toNum(now)), first = last - WEEKS + 1;
  let months = '', cells = '', shown = '';
  for (let w = first; w <= last; w++) {
    const start = D.weekStart(w), m = D.monthName(start).slice(0, 3);
    if (m !== shown && w > first && w < last - 1) months += `<i style="grid-column:${w - first + 1}">${m}</i>`;
    shown = m;
    for (let n = start; n < start + 7; n++) {
      const date = D.fromNum(n);
      cells += date > now ? '<b class="blank"></b>' : `<b class="l${S.level(S.progress(date))}" data-date="${date}"></b>`;
    }
  }
  return `<div class="card chart year">
    <div class="year-row"><div class="days" aria-hidden="true"><i>Mon</i><i>Wed</i><i>Fri</i></div>
      <div class="year-scroll" tabindex="0" role="group" aria-label="Habits done each day for the past year. Use the arrow keys to read each day."><div class="months-row" aria-hidden="true">${months}</div><div class="squares">${cells}</div></div></div>
    <div class="year-foot"><span class="year-read" aria-live="polite"></span><span class="key" aria-hidden="true">Less ${[0, 1, 2, 3, 4].map((l) => `<b class="l${l}"></b>`).join('')} More</span></div></div>`;
}

function yearEvents(el, now) {
  const box = $('.squares', el), scroll = $('.year-scroll', el);
  const first = D.weekStart(D.weekOf(D.toNum(now)) - WEEKS + 1), end = D.toNum(now);
  const pick = (date) => {
    day = date;
    $('.on', box)?.classList.remove('on');
    const cell = date && $(`[data-date="${date}"]`, box);
    cell?.classList.add('on');
    const active = date ? S.habitsOn(date) : [];
    $('.year-read', el).innerHTML = !cell ? 'Tap a square' : `${date === now ? 'Today' : D.shortDate(D.toNum(date))}<br>${active.length ? `${active.filter((h) => S.isDone(h.id, date)).length} of ${active.length} habits` : 'No habits due'}`;
    $('.key', el).hidden = !!cell;
    $('.year-open', el)?.remove();
    if (cell) $('.year-foot', el).insertAdjacentHTML('beforeend', `<button type="button" class="link year-open" data-act="open-day" data-date="${date}">Open</button>`);
  };
  // Nearest square, so a fingertip doesn't have to hit one exactly.
  box.addEventListener('click', (e) => {
    const r = box.getBoundingClientRect();
    const col = Math.min(WEEKS - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * WEEKS)));
    const row = Math.min(6, Math.max(0, Math.floor((e.clientY - r.top) / r.height * 7)));
    const date = D.fromNum(Math.min(end, first + col * 7 + row));
    pick(date === day ? null : date);
  });
  scroll.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    pick(D.fromNum(Math.max(first, Math.min(end, day ? D.toNum(day) + step : end))));
    $('.on', box).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  pick(day);
}

export function renderGraphs(el, now) {
  const p = S.performance(range, now);
  if (!p.habits.length && p.average === null) {
    el.innerHTML = `<div class="card empty"><p>Your graphs start once you add a habit.</p><button type="button" class="pill filled" data-act="add-habit">Add a habit</button></div>`;
    return;
  }
  if (picked >= p.bars.length) picked = null;
  const yearAt = $('.year-scroll', el)?.scrollLeft;
  const tableOpen = $('details', el)?.open;
  el.innerHTML = `${yearHtml(now)}
    <div class="ranges" role="radiogroup" aria-label="Time range">${Object.entries(LABELS).map(([k, v]) => `<button type="button" role="radio" aria-checked="${k === range}" data-range="${k}">${v}</button>`).join('')}</div>
    <div class="card chart">
      <div class="readout" aria-live="polite"></div>
      <div class="plot" tabindex="0" role="group" aria-label="Habits done per ${range === 'half' ? 'week' : 'day'}. Use the left and right arrow keys to read each bar.">
        <span class="line" style="bottom:100%"><i>100%</i></span><span class="line" style="bottom:50%"><i>50%</i></span><span class="line base" style="bottom:0"><i>0%</i></span>
        <div class="bars ${range}">${p.bars.map((b) => `<span class="${b.value === null ? 'none' : ''}"><b style="height:${(b.value || 0) * 100}%"></b></span>`).join('')}</div>
      </div>
      <div class="ticks">${p.bars.map((b, i) => `<span><i>${axisLabel(b, i, p.bars)}</i></span>`).join('')}</div>
    </div>
    <div class="tiles"><div class="card"><small>To-dos finished</small><strong>${p.todos.done}<em> of ${p.todos.total}</em></strong></div>
      <div class="card"><small>Journal entries</small><strong>${p.journal}</strong></div></div>
    <div class="head"><h2>Each habit</h2></div>
    <div class="list">${p.habits.map(({ habit, done, total }) => `<div class="card meter">
      <div><strong>${esc(habit.name)}</strong><b>${total ? pct(done / total) : '–'}</b></div>
      <span class="bar"><i style="width:${total ? (done / total) * 100 : 0}%"></i></span>
      <small>${done} of ${total} ${S.ruleOn(habit, now).kind === 'daily' ? (total === 1 ? 'day' : 'days') : total === 1 ? 'time' : 'times'} • Streak ${S.streak(habit, now)} • Best ${S.bestStreak(habit, now)}</small></div>`).join('')}</div>
    <details ${tableOpen ? 'open' : ''}><summary>Show the graph as a table</summary><table><thead><tr><th>${range === 'half' ? 'Week' : 'Day'}</th><th>Habits done</th></tr></thead>
      <tbody>${[...p.bars].reverse().map((b) => `<tr><td>${barName(b, now)}</td><td>${barValue(b)}</td></tr>`).join('')}</tbody></table></details>
    <p class="quiet">Today counts towards the percentages once every habit is done or the day is over.</p>`;

  yearEvents(el, now);
  $('.year-scroll', el).scrollLeft = yearAt ?? 1e6; // start at today

  const plot = $('.plot', el), cells = [...$('.bars', el).children];
  const pick = (i) => {
    picked = i;
    const b = p.bars[i];
    plot.classList.toggle('picking', !!b);
    cells.forEach((c, n) => c.classList.toggle('on', n === i));
    $('.readout', el).innerHTML = b
      ? `<strong>${b.value === null ? '–' : pct(b.value)}</strong><span>${barName(b, now)}<br>${barValue(b)}</span>${range === 'half' ? '' : `<button type="button" class="link" data-act="open-day" data-date="${b.from}">Open</button>`}`
      : `<strong>${p.average === null ? '–' : pct(p.average)}</strong><span>${summary(p)}</span>`;
  };
  const at = (e) => {
    const r = $('.bars', el).getBoundingClientRect();
    return Math.max(0, Math.min(p.bars.length - 1, Math.floor((e.clientX - r.left) / r.width * p.bars.length)));
  };
  let pressed = null;
  plot.addEventListener('pointerdown', (e) => { const i = at(e); pressed = i === picked ? i : null; pick(i); });
  plot.addEventListener('pointermove', (e) => { const i = at(e); if (i !== picked && (e.buttons || e.pointerType === 'mouse')) { pressed = null; pick(i); } });
  // Tapping the picked bar again goes back to the overall number.
  plot.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && pressed !== null) pick(null); });
  plot.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); pick(picked === null ? p.bars.length - 1 : Math.max(0, Math.min(p.bars.length - 1, picked + step))); }
    if (e.key === 'Escape') pick(null);
  });
  // With a mouse, the overall number returns when the pointer leaves the card, so Open stays reachable.
  $('.chart', el).addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') pick(null); });
  el.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => {
    range = b.dataset.range;
    picked = null;
    renderGraphs(el, now);
    $(`[data-range=${range}]`, el).focus({ preventScroll: true });
  }));
  pick(picked);
}
