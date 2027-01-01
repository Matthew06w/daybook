// Spring and gesture code. Follows the apple-design skill (github.com/emilkowalski/skills):
// motion starts from what is on screen, keeps the finger's speed, and can be grabbed at any time.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export class Spring {
  constructor(onUpdate) { this.x = 0; this.v = 0; this.onUpdate = onUpdate; this.frame = 0; }
  set(x) { this.stop(); this.x = x; this.onUpdate(x); }
  stop() { cancelAnimationFrame(this.frame); this.frame = 0; this.v = 0; }
  // damping 1 = no bounce. response = seconds to reach the target, roughly.
  to(target, { velocity = this.v, damping = 1, response = 0.36, done } = {}) {
    cancelAnimationFrame(this.frame);
    if (reduced.matches) { this.set(target); done?.(); return; }
    this.v = velocity;
    const k = (2 * Math.PI / response) ** 2;
    const c = 4 * Math.PI * damping / response;
    let last = performance.now();
    const tick = (now) => {
      let dt = Math.min(Math.max(now - last, 0) / 1000, 0.064);
      last = now;
      for (; dt > 0; dt -= 0.002) {
        const h = Math.min(dt, 0.002);
        this.v += (-k * (this.x - target) - c * this.v) * h;
        this.x += this.v * h;
      }
      if (Math.abs(this.x - target) < 0.4 && Math.abs(this.v) < 8) {
        this.set(target);
        done?.();
        return;
      }
      this.onUpdate(this.x);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
}

// Where a flick would come to rest.
export const project = (v, d = 0.998) => (v / 1000) * d / (1 - d);
export const rubberband = (over, size, c = 0.55) => (over * size * c) / (size + c * Math.abs(over));

// One-axis drag. Waits for 10px of movement so taps and scrolling still work.
export function drag(el, { axis, allow = () => true, onStart, onMove, onEnd, onTap }) {
  let p = null;
  let justDragged = false;
  const main = (e) => (axis === 'x' ? e.clientX : e.clientY);
  const cross = (e) => (axis === 'x' ? e.clientY : e.clientX);

  el.addEventListener('pointerdown', (e) => {
    if (p || !e.isPrimary || e.button !== 0 || !allow(e)) return;
    p = { id: e.pointerId, m: main(e), c: cross(e), on: false, hist: [] };
    justDragged = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!p || e.pointerId !== p.id) return;
    if (!p.on) {
      const dm = Math.abs(main(e) - p.m), dc = Math.abs(cross(e) - p.c);
      if (Math.max(dm, dc) < 10) return;
      if (dc > dm) { p = null; onTap?.(); return; }
      p.on = true;
      p.m = main(e);
      el.setPointerCapture(e.pointerId);
      onStart?.();
    }
    p.hist.push([e.timeStamp, main(e)]);
    while (p.hist.length > 2 && e.timeStamp - p.hist[0][0] > 90) p.hist.shift();
    onMove(main(e) - p.m);
  });
  const end = (e) => {
    if (!p || e.pointerId !== p.id) return;
    const { on, hist } = p;
    p = null;
    if (!on) { onTap?.(); return; }
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 0);
    const a = hist[0], b = hist[hist.length - 1];
    const still = e.timeStamp - b[0] > 90;
    onEnd(e.type === 'pointercancel' || still || b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]) * 1000);
  };
  // Listen on window: before capture starts, the finger may lift outside the element.
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => { if (justDragged) { e.preventDefault(); e.stopPropagation(); } }, true);
}

// Endless horizontal pages, one per whole number. Keeps the page before and after ready.
export class Pager {
  constructor(el, { index, render, onChange }) {
    Object.assign(this, { el, index, render, onChange, nodes: new Map() });
    el.classList.add('pager');
    this.track = document.createElement('div');
    this.track.className = 'track';
    el.append(this.track);
    this.spring = new Spring((x) => { this.track.style.transform = x ? `translate3d(${x}px,0,0)` : 'none'; });
    this.layout();
    let from = 0;
    drag(el, {
      axis: 'x',
      // Dragging inside the text you are editing should move the cursor instead.
      allow: (e) => !(e.target === document.activeElement && e.target.matches('input, textarea')),
      onStart: () => { this.spring.stop(); from = this.spring.x; },
      onMove: (d) => this.spring.set(from + d),
      onEnd: (v) => {
        const w = el.clientWidth;
        const rest = this.spring.x + project(v);
        const step = rest < -w / 2 ? 1 : rest > w / 2 ? -1 : 0;
        if (step) this.shift(step);
        this.spring.to(0, { velocity: v });
      },
    });
  }
  // Moves to the next page at once, offset so nothing jumps on screen. The spring then closes the gap.
  shift(step) {
    this.index += step;
    this.layout();
    const x = this.spring.x + step * this.el.clientWidth;
    const v = this.spring.v;
    this.spring.set(x);
    this.spring.v = v;
    this.onChange?.(this.index);
  }
  go(index) {
    const step = index - this.index;
    if (!step) return;
    if (Math.abs(step) === 1) { this.shift(step); this.spring.to(0); return; }
    this.spring.set(0);
    this.index = index;
    this.layout();
    this.nodes.get(index).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    this.onChange?.(index);
  }
  layout() {
    for (const [i, node] of this.nodes) if (Math.abs(i - this.index) > 1) { node.remove(); this.nodes.delete(i); }
    for (let i = this.index - 1; i <= this.index + 1; i++) {
      let node = this.nodes.get(i);
      if (!node) {
        node = document.createElement('div');
        node.className = 'page';
        this.nodes.set(i, node);
        this.track.append(node);
        this.render(node, i);
      }
      node.style.left = `${(i - this.index) * 100}%`;
      node.inert = i !== this.index;
    }
  }
  refresh() { for (const [i, node] of this.nodes) this.render(node, i); }
  get current() { return this.nodes.get(this.index); }
}
