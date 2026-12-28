// The aquarium. A small canvas scene whose water height is the volunteer's progress.
import { drawFish, speciesAt } from './fish.js';

const DRESS = { day: { ink: '#1b1b1b', air: 'rgba(255,255,255,.62)' }, night: { ink: '#fffdf6', air: 'rgba(255,253,246,.13)' } };
const WATER = { back: '#4a78f2', body: '#2450d3', deep: '#1c3fb0', shine: '#a9c1ff' };
const SAND = { fill: '#f0b41c', dot: '#b97a10' };
const LEAF = ['#3c9440', '#62b84c', '#2f7a38'];

// Shares of the tank's height. The zero line sits above the sand so the first fish has room to swim.
export const TOP = 0.085, ZERO = 0.80, FLOOR = 0.915;

/** Where the surface sits for a fraction of the goal, as a share of the tank's height from the top. */
export const surfaceAt = fraction => ZERO - (ZERO - TOP) * Math.max(0, Math.min(1, fraction));

const seeded = key => { let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }; };
const mix = (a, b, t) => a + (b - a) * t;

export class Tank {
  constructor(canvas, { still = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.still = still;
    this.dress('day');
    this.surface = 1;               // share of the height from the top; 1 is a dry tank
    this.fish = [];
    this.bubbles = [];
    this.columns = [];
    this.time = 0;
    this.last = 0;
    this.boost = false;             // full frame rate while the pour is running
    this.running = false;
    this.visible = true;
    this.frame = this.frame.bind(this);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || 284, h = this.canvas.clientHeight || 200, dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.15);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    const n = Math.max(12, Math.round(w / 7));
    this.columns = Array.from({ length: n + 1 }, () => ({ y: 0, v: 0 }));
    this.draw();
  }

  /** Dark glass on a light sheet, or light glass on the darkened screen. */
  dress(name) { Object.assign(this, DRESS[name]); }

  /** Shows a state at once: water height and the fish that belong in it. */
  set({ fraction, dry, fish }) {
    this.surface = dry ? 1 : surfaceAt(fraction);
    this.sync(fish);
    this.draw();
  }

  /** Keeps fish that are still in the list, lets the others go, brings in the new ones. */
  sync(list) {
    const known = new Map(this.fish.map(f => [f.key, f]));
    this.fish = list.map(({ key, species }, i) => {
      const old = known.get(key);
      if (old) { old.species = species; return old; }
      const f = this.spawn(key, species);
      f.x = 0.12 + ((i * 0.75488 + 0.5) % 1) * 0.76; f.depth = 0.06 + ((i * 0.56984 + 0.3) % 1) * 0.88;
      return f;
    });
  }

  spawn(key, species, at) {
    const r = seeded(key + species), dir = r() > 0.5 ? 1 : -1;
    return { key, species, x: at?.x ?? mix(0.14, 0.86, r()), depth: mix(0.12, 0.9, r()), y: at?.y ?? null, vy: at?.vy ?? 0, dir, face: dir, phase: r() * 6.28, speed: mix(9, 19, r()), turn: 2 + r() * 6, size: at?.size ?? 0, near: r() > 0.45, dart: at ? 1 : 0, roll: at?.roll ?? 0 };
  }

  /** A fish that just fell in. Coordinates are in tank pixels. */
  drop(key, species, { x, y, vy, size, roll }) { this.fish.push(this.spawn(key, species, { x: x / this.w, y, vy, size, roll })); }

  /** Pushes the surface down at x, which sends ripples both ways. */
  splash(x, force) {
    const n = this.columns.length - 1, at = (x / this.w) * n;
    for (let i = 0; i <= n; i++) { const d = Math.abs(i - at); if (d < 3) this.columns[i].v += force * (1 - d / 3); }
  }

  poke(x, y) {
    if (this.still) return;
    this.splash(x, 90);
    for (const f of this.fish) {
      const dx = f.x * this.w - x, dy = (f.y ?? 0) - y;
      if (Math.hypot(dx, dy) < 90) { f.dir = dx >= 0 ? 1 : -1; f.dart = 1; f.turn = 1.5 + Math.random() * 2; }
    }
    for (let i = 0; i < 4; i++) this.bubbles.push({ x: x + (Math.random() - 0.5) * 14, y: Math.max(y, this.surface * this.h + 6), r: 1.5 + Math.random() * 2.5, w: Math.random() * 6 });
  }

  /** Without animation, the fish still have to find their places. */
  rest() { for (let i = 0; i < 60; i++) this.step(0.05); this.draw(); }

  start() { if (this.still) { this.rest(); return; } if (!this.running) { this.running = true; this.last = 0; this.loop = requestAnimationFrame(this.frame); } }
  stop() { this.running = false; cancelAnimationFrame(this.loop); }

  frame(now) {
    if (!this.running) return;
    this.loop = requestAnimationFrame(this.frame);
    if (!this.visible || document.hidden) { this.last = 0; return; }
    if (!this.last) { this.last = now; return; }
    const dt = (now - this.last) / 1000;
    if (!this.boost && dt < 0.03) return;                // about 30 frames a second is plenty for swimming
    this.last = now;
    this.step(Math.min(dt, 0.05));
    this.draw();
  }

  step(dt) {
    this.time += dt;
    const { columns: c, h, w } = this, n = c.length;
    for (let pass = 0; pass < 2; pass++) {
      const d = dt / 2;
      for (const p of c) { p.v += (-120 * p.y - 2.6 * p.v) * d; }
      for (let i = 0; i < n; i++) { const l = c[i - 1]?.y ?? c[i].y, r = c[i + 1]?.y ?? c[i].y; c[i].v += (l + r - 2 * c[i].y) * 900 * d; }
      for (const p of c) p.y += Math.max(-600, Math.min(600, p.v)) * d;
    }
    const top = this.surface * h, floor = FLOOR * h, room = floor - top;
    if (room < 6) return;
    for (const f of this.fish) {
      const sp = speciesAt(f.species), size = this.sizeOf(f);
      f.size = f.size ? mix(f.size, size, Math.min(1, dt * 3)) : size;
      f.turn -= dt; f.dart = Math.max(0, f.dart - dt * 0.9);
      const half = (f.size * sp.size) / 2 / w, slow = sp.upright ? 0.35 : sp.id === 'shark' ? 0.8 : 1;
      const v = (f.speed * slow * (h / 200) * (1 + f.dart * 5)) / w;
      f.x += f.dir * v * dt;
      if (f.x < half + 0.02) { f.dir = 1; f.x = Math.max(f.x, half * 0.8); }
      else if (f.x > 0.98 - half) { f.dir = -1; f.x = Math.min(f.x, 1 - half * 0.8); }
      else if (f.turn < 0) { f.turn = 3 + Math.random() * 7; if (Math.random() < 0.55) f.dir *= -1; else f.depth = mix(0.08, 0.94, Math.random()); }
      f.face += Math.sign(f.dir - f.face) * Math.min(Math.abs(f.dir - f.face), dt * 6);
      const goal = this.depthY(f, top, floor) + Math.sin(this.time * (sp.upright ? 1.4 : 0.9) + f.phase) * (sp.upright ? 5 : 2.5);
      if (f.y === null) f.y = goal;
      // A falling fish keeps its speed for a moment, then the water takes over.
      f.vy *= Math.exp(-3.2 * dt);
      f.y += f.vy * dt + (goal - f.y) * Math.min(1, dt * (Math.abs(f.vy) > 30 ? 0.4 : 1.6));
      f.y = Math.min(f.y, floor - 2);
      f.roll *= Math.exp(-3 * dt);
      f.phase += dt * (f.dart * 10);
    }
    // Fish that overlap drift apart instead of swimming as one clump.
    for (let i = 0; i < this.fish.length; i++) for (let j = i + 1; j < this.fish.length; j++) {
      const p = this.fish[i], q = this.fish[j], dx = (p.x - q.x) * w, dy = (p.y ?? 0) - (q.y ?? 0), reach = (p.size + q.size) * 0.46;
      if (Math.abs(dx) < reach && Math.abs(dy) < reach * 0.62) {
        const push = dt * 0.55 * (dy === 0 ? (i % 2 ? 1 : -1) : Math.sign(dy));
        p.depth = Math.max(0.03, Math.min(0.97, p.depth + push)); q.depth = Math.max(0.03, Math.min(0.97, q.depth - push));
        const side = Math.sign(dx || 1) * dt * 0.02; p.x += side; q.x -= side;
      }
    }
    if (Math.random() < dt * 0.55 && this.bubbles.length < 14) this.bubbles.push({ x: mix(0.08, 0.92, Math.random()) * w, y: floor - 2, r: 1.2 + Math.random() * 2.2, w: Math.random() * 6 });
    for (const b of this.bubbles) { b.y -= (18 + b.r * 9) * dt; b.x += Math.sin(this.time * 3 + b.w) * 6 * dt; }
    this.bubbles = this.bubbles.filter(b => b.y > top + b.r + 1);
  }

  sizeOf(f) {
    const sp = speciesAt(f.species), room = (FLOOR - this.surface) * this.h;
    const tall = sp.id === 'angel' ? 1.28 : sp.upright ? 1.12 : sp.id === 'lion' ? 0.95 : 0.6;
    const crowd = this.fish.length > 11 ? 0.84 : 1;
    return Math.max(14, Math.min(this.h * 0.25 * crowd, (room * 0.8) / (tall * sp.size)));
  }

  depthY(f, top, floor) {
    const sp = speciesAt(f.species), tall = sp.id === 'angel' ? 0.66 : sp.upright ? 0.56 : sp.id === 'lion' ? 0.5 : 0.36;
    const pad = f.size * sp.size * tall + 3, a = top + pad + 2, b = floor - pad + 3;
    return a >= b ? (top + floor) / 2 + 1 : mix(a, b, f.depth);
  }

  heightAt(x) {
    const n = this.columns.length - 1, p = Math.max(0, Math.min(n, (x / this.w) * n)), i = Math.min(n - 1, Math.floor(p));
    const base = mix(this.columns[i].y, this.columns[i + 1].y, p - i), t = this.time;
    const wave = this.still ? 0 : Math.sin(x * 0.045 + t * 1.5) * 1.3 + Math.sin(x * 0.021 - t * 0.9) * 1.1;
    return this.surface * this.h + base + wave;
  }

  draw() {
    const { ctx: c, w, h, dpr } = this;
    if (!w || !h) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const inset = 1.5, r = 7, floor = FLOOR * h, top = this.surface * h, wet = top < floor - 2;

    c.save();
    // Drawn by hand, because iPhones that stayed on iOS 15 have no roundRect.
    c.beginPath(); c.moveTo(inset, -10); c.lineTo(w - inset, -10); c.arcTo(w - inset, h - inset, w - inset - r, h - inset, r); c.arcTo(inset, h - inset, inset, h - inset - r, r); c.closePath(); c.clip();
    c.fillStyle = this.air; c.fillRect(0, 0, w, h);

    this.plants(c, w, floor, top, wet, false);
    if (wet) {
      c.fillStyle = WATER.back; this.waterPath(c, 5, -3.4); c.fill();
      c.fillStyle = WATER.body; this.waterPath(c, 0, 0); c.fill();
      c.fillStyle = WATER.deep;
      const mid = mix(top, h, 0.62);
      c.beginPath(); c.moveTo(0, h); c.lineTo(0, mid);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, mid + Math.sin(x * 0.03 + this.time * 0.5) * 4);
      c.lineTo(w, mid); c.lineTo(w, h); c.fill();
      for (const f of this.fish) if (!f.near) this.drawOne(c, f);
      this.plants(c, w, floor, top, wet, true);
      for (const f of this.fish) if (f.near) this.drawOne(c, f);
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.2;
      for (const b of this.bubbles) { c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.stroke(); }
      c.strokeStyle = WATER.shine; c.lineWidth = 2.4; c.beginPath();
      for (let x = 0; x <= w; x += 4) c[x ? 'lineTo' : 'moveTo'](x, this.heightAt(x) + 1);
      c.stroke();
    }
    // Sand
    c.fillStyle = SAND.fill; c.beginPath(); c.moveTo(0, h); c.lineTo(0, floor + 3);
    for (let x = 0; x <= w; x += 6) c.lineTo(x, floor + 1 + Math.sin(x * 0.028 + 1) * 3.2 + Math.sin(x * 0.075) * 1.1);
    c.lineTo(w, h); c.fill();
    c.fillStyle = SAND.dot;
    for (let i = 0; i < w / 11; i++) { const x = (i * 37.7) % w, y = floor + 7 + ((i * 5.3) % Math.max(1, h - floor - 10)); c.beginPath(); c.arc(x, y, i % 3 ? 1 : 1.7, 0, 7); c.fill(); }
    // Two strokes of light on the pane
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(w - 15, 22); c.lineTo(w - 15, 22 + h * 0.17); c.moveTo(w - 15, 30 + h * 0.17); c.lineTo(w - 15, 33 + h * 0.17); c.stroke();
    c.restore();

    // The glass itself: open at the top, with a rim on both sides
    c.strokeStyle = this.ink; c.lineWidth = 3; c.lineJoin = c.lineCap = 'round';
    c.beginPath(); c.moveTo(inset, inset); c.lineTo(inset, h - r - inset); c.arcTo(inset, h - inset, inset + r, h - inset, r); c.lineTo(w - inset - r, h - inset); c.arcTo(w - inset, h - inset, w - inset, h - inset - r, r); c.lineTo(w - inset, inset); c.stroke();
  }

  waterPath(c, shift, dy) {
    const { w, h } = this;
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) c.lineTo(x, dy ? this.surface * h + dy + (this.still ? 0 : Math.sin(x * 0.038 - this.time * 1.2 + shift) * 1.9) : this.heightAt(x));
    c.lineTo(w, h); c.closePath();
  }

  drawOne(c, f) {
    if (f.y === null || !f.size) return;
    c.save();
    c.translate(f.x * this.w, f.y);
    const turn = Math.sign(f.face) * Math.max(0.12, Math.abs(f.face));
    c.scale(turn, 1); c.rotate(f.roll);
    drawFish(c, f.species, f.size, this.still ? 0.2 : Math.sin(this.time * (5 + f.dart * 9) + f.phase));
    c.restore();
  }

  /** Reeds that grow with the water: sprouts in a new tank, tall by the end. */
  plants(c, w, floor, top, wet, front) {
    const room = wet ? floor - top : 0;
    const clumps = front ? [[0.875, 0.72, 3], [0.1, 0.5, 2]] : [[0.17, 0.9, 3], [0.8, 0.95, 2]];
    clumps.forEach(([at, share, blades], k) => {
      for (let i = 0; i < blades; i++) {
        const tall = Math.max(9 - i * 2, room * share * (1 - i * 0.2)), x = w * at + (i - (blades - 1) / 2) * 9;
        const sway = this.still ? 3 : Math.sin(this.time * 0.8 + i + k * 2) * tall * 0.07, lean = (i - 1) * tall * 0.1;
        c.fillStyle = LEAF[(i + k + (front ? 0 : 2)) % 3];
        c.beginPath(); c.moveTo(x - 3.2, floor + 5);
        c.bezierCurveTo(x - 6 + lean * 0.3, floor - tall * 0.4, x + lean + sway * 0.4, floor - tall * 0.7, x + lean + sway, floor - tall);
        c.bezierCurveTo(x + 5 + lean + sway * 0.4, floor - tall * 0.62, x + 5 + lean * 0.3, floor - tall * 0.35, x + 3.2, floor + 5);
        c.fill();
      }
    });
  }
}
