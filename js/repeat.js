// How often a habit repeats: the wording, and the picker used when adding or editing one.
import * as D from './dates.js';
import { $, icon } from './ui.js';

const KINDS = { daily: 'Every day', days: 'Chosen days', every: 'Every few days' };
const MAX = 60;

export function describeRule(r) {
  if (r.kind === 'every') return r.every === 1 ? 'Every day' : `Every ${r.every} days`;
  if (r.kind !== 'days' || r.days.length === 7) return 'Every day';
  const names = [...r.days].sort().map((d) => D.weekStart(0) + d);
  return names.length === 1 ? `Every ${D.weekdayLong(names[0])}` : names.map(D.weekday).join(', ');
}

export function repeatPicker(el, rule, today) {
  let kind = rule.kind;
  let days = rule.days ? [...rule.days] : [D.dayOfWeek(D.toNum(today))];
  let every = rule.every || 4;
  let start = rule.start || today;

  function draw() {
    el.innerHTML = `<fieldset class="field"><legend>Repeat</legend><div class="kinds" role="radiogroup" aria-label="Repeat">${Object.entries(KINDS).map(([k, v]) => `<button type="button" role="radio" aria-checked="${k === kind}" class="pill ${k === kind ? 'filled' : 'outline'}" data-repeat="${k}">${v}</button>`).join('')}</div></fieldset>
      ${kind === 'days' ? `<div class="weekdays" role="group" aria-label="Days">${Array.from({ length: 7 }, (_, d) => `<button type="button" aria-pressed="${days.includes(d)}" data-weekday="${d}" aria-label="${D.weekdayLong(D.weekStart(0) + d)}">${D.weekday(D.weekStart(0) + d)}</button>`).join('')}</div>
        <p class="quiet">For once a week, choose one day.</p>` : ''}
      ${kind === 'every' ? `<div class="stepper"><button type="button" class="round" data-step="-1" aria-label="Fewer days">${icon('minus')}</button><output aria-live="polite">Every ${every} days</output><button type="button" class="round" data-step="1" aria-label="More days">${icon('plus')}</button></div>
        <label class="field"><span>Counting from</span><input type="date" name="first" value="${start}"></label>` : ''}`;
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.repeat) { kind = b.dataset.repeat; draw(); $(`[data-repeat=${kind}]`, el).focus({ preventScroll: true }); }
    if (b.dataset.weekday) {
      const d = Number(b.dataset.weekday);
      days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort();
      b.setAttribute('aria-pressed', days.includes(d));
    }
    if (b.dataset.step) { every = Math.max(2, Math.min(MAX, every + Number(b.dataset.step))); $('output', el).textContent = `Every ${every} days`; }
  });
  el.addEventListener('input', (e) => { if (e.target.name === 'first') start = e.target.value; });
  draw();

  return {
    problem: () => (kind === 'days' && !days.length ? 'Choose at least one day.' : kind === 'every' && !start ? 'Choose the day to count from.' : ''),
    rule: () => ({ daily: { kind }, days: { kind, days }, every: { kind, every, start } })[kind],
  };
}
