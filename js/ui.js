import { Spring, drag, project, rubberband } from './motion.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const paths = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m6 12.5 4 4 8-9"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  up: '<path d="M12 18V6m-5 5 5-5 5 5"/>',
  person: '<circle cx="12" cy="8.5" r="3.7"/><path d="M5 19.5c.8-3.6 3.5-5.3 7-5.3s6.2 1.7 7 5.3"/>',
  minus: '<path d="M5 12h14"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  day: '<rect x="4" y="5" width="16" height="15" rx="4"/><path d="m8.5 12.8 2.5 2.4 4.5-5"/>',
  chart: '<path d="M6 19v-6M12 19V5M18 19v-9"/>',
  settings: '<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.5"/><circle cx="8" cy="16" r="2.5"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4 4"/>',
};
export const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;

// Bottom sheet. Drag the top of it down to close.
let current = null;
export const closeSheet = () => current?.close();
export function openSheet({ title, body, action, className = '', onAction, onClose }) {
  current?.close(true);
  const returnTo = document.activeElement;
  const root = document.createElement('div');
  root.className = `sheet-root ${className}`;
  root.innerHTML = `
    <div class="scrim"></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <header class="sheet-head">
        <span class="grabber"></span>
        <button type="button" class="round" data-close aria-label="Close">${icon('close')}</button>
        <h2 id="sheet-title" tabindex="-1">${esc(title)}</h2>
        ${action ? `<button type="button" class="pill filled" data-action>${esc(action)}</button>` : '<span class="head-space"></span>'}
      </header>
      <div class="sheet-body">${body}</div>
    </section>`;
  document.body.append(root);
  const sheet = $('.sheet', root), scrim = $('.scrim', root), app = $('#app');
  app.inert = true;

  const height = () => sheet.offsetHeight;
  const spring = new Spring((y) => {
    sheet.style.transform = y ? `translate3d(0,${y}px,0)` : 'none';
    scrim.style.opacity = Math.max(0, Math.min(1, 1 - y / height()));
  });
  spring.set(height());
  spring.to(0);

  const api = {
    root,
    close(now = false, velocity) {
      if (current === api) {
        current = null;
        app.inert = false;
        root.classList.add('closing');
        root.inert = true;
        document.activeElement?.blur?.();
        if (returnTo?.isConnected && !returnTo.matches('input, textarea')) returnTo.focus({ preventScroll: true });
        onClose?.();
      }
      if (now) { spring.stop(); root.remove(); return; }
      spring.to(height() + 20, { velocity, response: 0.32, done: () => root.remove() });
    },
  };
  current = api;

  let from = 0;
  drag($('.sheet-head', root), {
    axis: 'y',
    allow: () => current === api,
    onStart: () => { spring.stop(); from = spring.x; },
    onMove: (d) => { const y = from + d; spring.set(y < 0 ? rubberband(y, height()) : y); },
    onEnd: (v) => {
      if (spring.x + project(v) > height() / 2) api.close(false, v);
      else spring.to(0, { velocity: v, damping: v ? 0.85 : 1, response: 0.3 });
    },
  });
  scrim.addEventListener('click', () => api.close());
  $('[data-close]', root).addEventListener('click', () => api.close());
  $('[data-action]', root)?.addEventListener('click', () => onAction());
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.close(); });
  $('#sheet-title', root).focus({ preventScroll: true });
  return api;
}

let toastTimer;
export function toast(message, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${undo ? '<button type="button">Undo</button>' : ''}`;
  el.classList.add('show');
  const hide = () => el.classList.remove('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, undo ? 6000 : 3000);
  $('button', el)?.addEventListener('click', () => { undo(); hide(); });
}

export function autogrow(ta) {
  const scroller = ta.closest('.page');
  const top = scroller?.scrollTop;
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight + 2}px`;
  if (scroller) scroller.scrollTop = top;
}
