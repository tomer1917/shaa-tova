// The aquarium as a page element: canvas, glass and the index tabs that serve as its scale.
import { h, reducedMotion } from './ui.js';
import { Tank, surfaceAt, TOP, ZERO } from './tank.js';
import { population, visibleFish, levelOf } from './fish.js';
import { totals, num, academicPhrase } from './hours.js';

// The divider colors of the manual, from the bottom of the tank up. The second value is the ink on them.
const TABS = [['#8a4b2a', '#fff'], ['#cf3d17', '#fff'], ['#ef7d1a', '#1b1b1b'], ['#f5c400', '#1b1b1b'], ['#3c8a35', '#fff'], ['#0a7a72', '#fff'], ['#1f3fb5', '#fff'], ['#5b45a8', '#fff'], ['#b3316e', '#fff']];

export class TankView {
  constructor() {
    this.canvas = h('canvas', { class: 'tank-canvas' });
    this.pale = h('div', { class: 'rail-layer rail-pale' });
    this.full = h('div', { class: 'rail-layer rail-full' });
    this.el = h('div', { class: 'tank', role: 'progressbar', 'aria-label': 'ההתקדמות אל היעד', 'aria-valuemin': 0 },
      h('div', { class: 'tank-pane' }, this.canvas), h('div', { class: 'rail', 'aria-hidden': 'true' }, this.pale, this.full));
    this.tank = new Tank(this.canvas, { still: reducedMotion() });
    this.marks = [];
    this.canvas.addEventListener('pointerdown', e => {
      const r = this.canvas.getBoundingClientRect();
      this.tank.poke(((e.clientX - r.left) / r.width) * this.tank.w, ((e.clientY - r.top) / r.height) * this.tank.h);
    });
    new ResizeObserver(() => { this.tank.resize(); this.labels(); }).observe(this.canvas);
    new IntersectionObserver(([e]) => { this.tank.visible = e.isIntersecting; }).observe(this.canvas);
  }

  /** Shows a saved state at once. `holdBack` leaves out a report that is about to be poured in. */
  show(state, { holdBack, marks = true } = {}) {
    cancelAnimationFrame(this.moving);
    const seen = holdBack ? { ...state, reports: state.reports.filter(r => r.id !== holdBack) } : state;
    const t = totals(seen), pop = population(seen);
    this.goal = state.goal;
    this.rail(marks ? pop.marks : [], t.done);
    this.tank.set({ fraction: t.fraction, dry: t.done <= 0, fish: visibleFish(pop.fish) });
    this.level(this.tank.surface);
    this.describe(t);
    this.tank.start();
  }

  /** Moves to a state while the first-run numbers are being typed. */
  glide(state, { marks = true } = {}) {
    const t = totals(state), pop = population(state);
    this.goal = state.goal;
    this.rail(marks ? pop.marks : [], t.done);
    this.tank.sync(visibleFish(pop.fish));
    this.describe(t);
    this.tween(t.done <= 0 ? 1 : surfaceAt(t.fraction), 700);
  }

  tween(to, ms) {
    cancelAnimationFrame(this.moving);
    const { tank } = this, from = tank.surface;
    if (tank.still) { tank.surface = to; this.level(to); tank.rest(); return; }
    if (Math.abs(to - from) < 0.001) return;
    const start = performance.now();
    const step = now => {
      const k = Math.min(1, (now - start) / ms);
      tank.surface = from + (to - from) * (1 - (1 - k) ** 3);
      this.level(tank.surface);
      if (k < 1) this.moving = requestAnimationFrame(step);
    };
    if (to < from) tank.splash(tank.w * 0.5, 60);
    this.moving = requestAnimationFrame(step);
  }

  describe(t) {
    this.el.setAttribute('aria-valuemax', t.goal);
    this.el.setAttribute('aria-valuenow', Math.min(t.goal, t.done));
    this.el.setAttribute('aria-valuetext', `${num(t.done)} מתוך ${academicPhrase(t.goal)}`);
  }

  rail(marks, done) {
    const current = levelOf(done, marks), key = marks.join() + '|' + current;
    if (key === this.railKey) return;
    this.railKey = key; this.marks = marks;
    const build = () => marks.map((m, i) => {
      const top = surfaceAt(m / this.goal) * 100, bottom = surfaceAt((marks[i - 1] ?? 0) / this.goal) * 100, [color, ink] = TABS[i % TABS.length];
      return h('div', { class: i === current ? 'rail-tab is-current' : 'rail-tab', style: { top: `${top}%`, height: `${bottom - top}%`, '--tab': color, '--tab-ink': ink } }, h('span', {}, num(m)));
    });
    this.pale.replaceChildren(...build());
    this.full.replaceChildren(...build());
    this.labels();
  }

  /** On a short tank only every second or third tab keeps its number. The goal always does. */
  labels() {
    const n = this.marks.length, each = Math.ceil((13.5 * n) / ((ZERO - TOP) * this.tank.h));
    for (const layer of [this.pale, this.full]) {
      layer.classList.toggle('is-tight', each > 1);
      [...layer.children].forEach((tab, i) => { tab.firstChild.hidden = (n - 1 - i) % each !== 0; });
    }
  }

  /** Moves the color on the index tabs together with the water. */
  level(surface) { this.full.style.clipPath = `inset(${Math.min(100, surface * 100)}% -12px 0 -12px)`; }
}
