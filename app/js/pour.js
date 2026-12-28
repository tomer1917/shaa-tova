// The celebration. The screen darkens, the aquarium comes to the middle, and a glass holding the reported
// hours is tipped into it. The water in the glass stays level, whatever no longer fits runs over the lip,
// and the tank rises by exactly what left the glass. A fish goes in with it.
import { h, reducedMotion } from './ui.js';
import { totals, num, academicPhrase } from './hours.js';
import { population, visibleFish, levelOf, speciesAt, drawFish, fishSvg } from './fish.js';
import { surfaceAt } from './tank.js';
import { bigCount, leftLine } from './home.js';

const WATER = '#3f6ff0', SHINE = '#a9c1ff';
const PAPER = ['#f5c400', '#ef7d1a', '#e0502a', '#4fae45', '#17a398', '#5b7df0', '#8a6fe0', '#ff7d9c', '#fffdf6'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const smooth = k => k * k * (3 - 2 * k);
const out = k => 1 - (1 - k) ** 3;

export async function pour(app, added, before) {
  const state = app.store.counter, after = totals(state), pop = population(state);
  const species = pop.fish.find(f => f.key === added.id)?.species ?? 0;
  const newLevel = levelOf(after.done, pop.marks) > levelOf(before.done, pop.marks);
  const finished = after.reached && !before.reached, first = before.done <= 0;
  const calm = reducedMotion();
  const view = app.tank, tank = view.tank;

  // ---------- the stage ----------
  const heading = h('h2', { class: 'pour-title', id: 'pour-title' }, finished ? 'בשעה טובה ומוצלחת!' : 'בשעה טובה!');
  const count = h('p', { class: 'pour-count', 'aria-hidden': 'true' }, bigCount(num(before.done)), h('span', {}, 'מתוך ', num(state.goal)));
  const text = h('div', { class: 'pour-text', id: 'pour-text' },
    h('p', {}, num(added.hours) === '1' ? 'נוספה שעה אקדמית אחת' : `נוספו ${academicPhrase(added.hours)}`),
    h('p', { class: 'pour-left' }, finished ? `כל ${num(state.goal)} השעות כבר באקווריום` : leftLine(after)),
    (newLevel || first) && h('p', { class: 'pour-fish' }, fishSvg(species, 40), h('span', {}, first ? 'הדג הראשון באקווריום: ' : 'דג חדש באקווריום: ', h('b', {}, speciesAt(species).name))));
  const again = h('button', { type: 'button', class: 'cta pour-close' }, finished ? 'חזרה למסך הראשי' : 'המשך');
  const report = finished ? h('button', { type: 'button', class: 'btn btn-wide' }, 'ייצוא הדוח') : null;
  const place = h('div', { class: 'pour-tank' });
  const canvas = h('canvas', { class: 'pour-canvas', 'aria-hidden': 'true' });
  // The words are there from the first moment for screen readers. On screen they wait for the water.
  const box = h('dialog', { class: 'pour', 'aria-labelledby': 'pour-title', 'aria-describedby': 'pour-text' }, h('div', { class: 'pour-shade' }),
    h('div', { class: 'pour-stage' }, heading, place, count, text, h('div', { class: 'pour-actions' }, again, report)), canvas);

  // ---------- bring the aquarium to the middle ----------
  const from = view.el.getBoundingClientRect();
  document.body.append(box);
  place.append(view.el);
  box.showModal();
  tank.dress('night'); tank.resize(); tank.boost = true;
  view.level(tank.surface); tank.start();
  if (!calm) fly(view.el, view.el.getBoundingClientRect(), from, 520);

  let finish; const closed = new Promise(r => { finish = r; });
  let done = false, loop = 0, began = 0;
  const T = { in: 420, tilt: 1180, spill: 1700, end: 3050, gone: 3500 };   // the script of the show, in ms

  function settle() {
    if (done) return;
    done = true;
    box.classList.add('is-done');
    count.firstChild.replaceWith(bigCount(num(after.done)));
    view.rail(pop.marks, after.done); view.describe(after);
    if (!calm) navigator.vibrate?.(finished ? [30, 60, 30] : 20);
  }

  async function close(where) {
    if (box.classList.contains('is-closing')) return;
    settle();
    cancelAnimationFrame(loop);
    // The main screen is drawn again underneath, then the aquarium travels back to its place on it.
    const shown = box.open;
    tank.boost = false;
    app.holdBack = null;
    app.render({ keepScroll: true });
    box.classList.add('is-closing');
    if (shown && !calm) {
      const { slot } = app.current, to = slot.getBoundingClientRect();
      place.append(view.el); tank.resize();
      await fly(view.el, view.el.getBoundingClientRect(), to, 400, true);
      slot.append(view.el); tank.resize();
    }
    box.close(); box.remove();
    app.watchers?.forEach(fn => fn());
    if (where) app.go(where);
    finish();
  }

  // A tap anywhere jumps to the end, so nobody has to wait for the show.
  const skip = () => { if (began) began = Math.min(began, performance.now() - T.end); };
  box.addEventListener('click', e => {
    if (!done) skip();
    else if (again.contains(e.target)) close();
    else if (report?.contains(e.target)) close('export');
  });
  // Escape, or the back gesture on Android
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });
  box.addEventListener('close', () => close());

  const target = surfaceAt(after.fraction), origin = tank.surface;
  if (calm) {
    // Fewer, gentler movements: the level changes at once and the words carry the news.
    tank.surface = target; tank.sync(visibleFish(pop.fish)); view.level(target); tank.rest(); settle();
    return closed;
  }

  // ---------- the scene ----------
  const c = canvas.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  let W = 0, H = 0;
  const fit = () => { W = innerWidth; H = innerHeight; canvas.width = W * dpr; canvas.height = H * dpr; };
  fit(); addEventListener('resize', fit);
  closed.then(() => removeEventListener('resize', fit));

  const glass = { top: 92, bottom: 70, height: 112 };
  const k = clamp(from.width / 330, 0.72, 1.15);
  for (const key of Object.keys(glass)) glass[key] *= k;
  const shape = [[0, 0], [(glass.top - glass.bottom) / 2, glass.height], [(glass.top + glass.bottom) / 2, glass.height], [glass.top, 0]];
  const load = clamp(0.5 + added.hours * 0.09, 0.55, 0.86);
  const full = area(shape), v0 = area(below(shape, levelFor(shape, full * load)));
  // A long fish has to fit in the glass too. It grows to its full size once it is in the tank.
  const inGlass = glass.top * 0.6 / Math.max(0.9, speciesAt(species).size);
  const drops = [], paper = [];
  // The count climbs in the finest step that either number needs, so it keeps its width.
  const places = 10 ** Math.max(...[before.done, after.done].map(n => (num(n).split('.')[1] ?? '').length));
  const fish = { x: 0, y: 0, vx: 0, vy: 0, state: 'glass', roll: 0 };
  let left = v0, shownLeft = v0, last = 0, burst = false;

  function scene(now) {
    loop = requestAnimationFrame(scene);
    if (!began) { began = last = now; }
    const t = now - began, dt = Math.min(0.034, (now - last) / 1000); last = now;
    const r = view.canvas.getBoundingClientRect(), scale = r.width / tank.w;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);

    // Tilt slowly at first, then all the way over.
    const enter = out(span(t, T.in, T.in + 520)), leave = smooth(span(t, T.end, T.gone));
    const angle = -(smooth(span(t, T.tilt, T.spill)) * 0.72 + smooth(span(t, T.spill, T.end - 150)) * 1.2) * (1 - leave * 0.25);
    const spun = shape.map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);
    // It hovers just above the tank, so the lip comes down as the glass tips over.
    const hang = Math.max(0, ...spun.map(p => p[1])), lip = { x: r.left + r.width * 0.56, y: r.top - Math.max(34 * k, hang + 9 * k) };
    const lift = (1 - enter) * -(lip.y + glass.height + 40) - leave * (lip.y + glass.height * 1.6);
    const turned = spun.map(([x, y]) => [lip.x + x, lip.y + lift + y]);

    // What the tipped glass can still hold is the part of it below the lip.
    const holds = area(below(turned, turned[0][1] + 0.5));
    if (t > T.tilt) left = Math.min(left, holds);
    if (t > T.end - 120) left = Math.max(0, left - v0 * dt * 3);
    shownLeft += (left - shownLeft) * Math.min(1, dt * 7);
    const poured = clamp(1 - shownLeft / v0, 0, 1), flow = left < v0 && shownLeft - left > v0 * 0.004 ? clamp((shownLeft - left) / (v0 * 0.06), 0.25, 1) : 0;

    // The tank follows the glass.
    tank.surface = origin + (target - origin) * poured;
    view.level(tank.surface);
    const wetTop = r.top + tank.surface * r.height, fall = Math.max(20, wetTop - lip.y);
    const landX = lip.x - 24 * k - fall * 0.1;

    const water = left > v0 * 0.01 ? below(turned, levelFor(turned, left)) : [];
    if (enter > 0 && leave < 1) drawGlass(turned, water);

    if (flow > 0 && lift === 0) {
      stream(lip, landX, wetTop, flow);
      tank.splash((landX - r.left) / scale, 26 * flow + Math.random() * 20);
      if (Math.random() < 0.5 * flow) drops.push({ x: landX + (Math.random() - 0.5) * 12, y: wetTop - 2, vx: (Math.random() - 0.5) * 150, vy: -70 - Math.random() * 150, r: 1.5 + Math.random() * 2.6 });
      if (Math.random() < 0.35) tank.bubbles.push({ x: clamp((landX - r.left) / scale + (Math.random() - 0.5) * 26, 6, tank.w - 6), y: tank.surface * tank.h + 14 + Math.random() * 30, r: 1.4 + Math.random() * 2.6, w: Math.random() * 6 });
    }

    // ---------- the fish: in the glass, over the lip, into the water ----------
    const size = Math.min(tank.h * 0.25 * scale, inGlass);
    if (fish.state === 'glass' && water.length > 2) {
      const mid = center(water), go = span(poured, 0.3, 0.56);
      fish.x = mid.x + Math.sin(now / 420) * 5 * (1 - go) + (lip.x + 2 - mid.x) * smooth(go);
      fish.y = mid.y + Math.sin(now / 300) * 2.5 * (1 - go) + (lip.y + lift + 3 - mid.y) * smooth(go);
      fish.roll = -0.15 * go;
      if (go >= 1) { fish.state = 'air'; fish.vx = -70 * k; fish.vy = -40 * k; }
    } else if (fish.state === 'glass' && t > T.tilt + 400) { fish.state = 'air'; fish.vx = -60; fish.vy = 0; }
    if (fish.state === 'air') {
      fish.vy += 900 * k * dt; fish.x += fish.vx * dt; fish.y += fish.vy * dt; fish.roll = clamp(fish.vy / 520, -0.3, 1.15);
      if (fish.y > wetTop + 2) {
        fish.state = 'in';
        tank.splash((fish.x - r.left) / scale, 330);
        for (let i = 0; i < 16; i++) drops.push({ x: fish.x + (Math.random() - 0.5) * 24, y: wetTop - 3, vx: (Math.random() - 0.5) * 260, vy: -130 - Math.random() * 230, r: 1.8 + Math.random() * 3.2 });
        tank.drop(added.id, species, { x: (fish.x - r.left) / scale, y: (fish.y - r.top) / scale, vy: clamp(fish.vy / scale, 60, 190), size: size / scale, roll: 0.9 });
        tank.fish.at(-1).dir = tank.fish.at(-1).face = -1;
      }
    }
    if (fish.state !== 'in' && enter > 0.02) {
      c.save(); c.translate(fish.x, fish.y); c.scale(-1, 1); c.rotate(fish.roll);
      drawFish(c, species, size, Math.sin(now / (fish.state === 'air' ? 45 : 130)));
      c.restore();
    }

    for (const d of drops) { d.vy += 720 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.vy > 0 && d.y > wetTop && d.x > r.left + 3 && d.x < r.right - 3) { d.dead = true; tank.splash((d.x - r.left) / scale, 14); } if (d.y > H + 10) d.dead = true; c.fillStyle = SHINE; c.beginPath(); c.arc(d.x, d.y, d.r, 0, 7); c.fill(); }
    for (let i = drops.length - 1; i >= 0; i--) if (drops[i].dead) drops.splice(i, 1);

    if (!done) {
      const value = num(Math.floor((before.done + (after.done - before.done) * poured) * places + 1e-6) / places);
      if (count.dataset.v !== value) { count.dataset.v = value; count.firstChild.replaceWith(bigCount(value)); }
    }
    if (t > T.end - 100 && !burst) { burst = true; fish.state = 'in'; tank.sync(visibleFish(pop.fish)); settle(); confetti(finished ? 230 : 120); }
    flutter(dt);
    if (t > T.gone && !paper.length && !drops.length) { cancelAnimationFrame(loop); tank.boost = false; c.clearRect(0, 0, W, H); }
  }

  function drawGlass(pts, water) {
    if (water.length > 2) {
      trace(water); c.fillStyle = WATER; c.fill();
      const y = Math.min(...water.map(p => p[1])), row = water.filter(p => p[1] < y + 1.2).map(p => p[0]);
      if (row.length > 1) { c.strokeStyle = SHINE; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(Math.min(...row) + 2, y + 1); c.lineTo(Math.max(...row) - 2, y + 1); c.stroke(); }
    }
    c.strokeStyle = '#fffdf6'; c.lineWidth = 3.4; c.lineJoin = c.lineCap = 'round';
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    // One stroke of light along the far side
    const [a, b] = [pts[3], pts[2]], [p, q] = [pts[0], pts[1]];
    const at = (u, w) => [a[0] + (b[0] - a[0]) * u + ((p[0] - a[0]) + ((q[0] - b[0]) - (p[0] - a[0])) * u) * w, a[1] + (b[1] - a[1]) * u + ((p[1] - a[1]) + ((q[1] - b[1]) - (p[1] - a[1])) * u) * w];
    c.strokeStyle = 'rgba(255,253,246,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(...at(0.16, 0.14)); c.lineTo(...at(0.5, 0.14)); c.stroke();
  }

  function stream(lip, x, y, flow) {
    const w = 13 * k * flow, wob = Math.sin(last / 60) * 1.3;
    c.fillStyle = WATER; c.beginPath(); c.moveTo(lip.x + 5, lip.y - 1);
    c.bezierCurveTo(lip.x - 12 * k, lip.y - 3, x + w * 0.4 + wob, lip.y + 20 * k, x + w * 0.42, y + 4);
    c.lineTo(x - w * 0.42, y + 4);
    c.bezierCurveTo(x - w * 0.5 + wob, lip.y + 22 * k, lip.x - 24 * k, lip.y - 8 * flow, lip.x + 3, lip.y - 9 * flow * k); c.fill();
    c.strokeStyle = SHINE; c.lineWidth = 2; c.beginPath(); c.moveTo(lip.x - 8 * k, lip.y - 3); c.quadraticCurveTo(x + 1 + wob, lip.y + 12 * k, x, y); c.stroke();
  }

  function confetti(n) {
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, kind = i % 3;
      paper.push({ x: W / 2 + side * W * (0.5 + Math.random() * 0.06), y: H * (0.42 + Math.random() * 0.2), vx: -side * (90 + Math.random() * 420), vy: -420 - Math.random() * 560, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 9, f: Math.random() * 6.28, vf: 5 + Math.random() * 9, w: kind === 0 ? 8 : 7 + Math.random() * 7, h: kind === 1 ? 5 : 9 + Math.random() * 5, kind, color: PAPER[i % PAPER.length] });
    }
  }

  function flutter(dt) {
    for (let i = paper.length - 1; i >= 0; i--) {
      const p = paper[i];
      p.vy += 760 * dt; p.vx *= Math.exp(-1.5 * dt); if (p.vy > 170) p.vy += (170 - p.vy) * Math.min(1, dt * 5);
      p.x += (p.vx + Math.sin(p.f * 0.7) * 26) * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.f += p.vf * dt;
      if (p.y > H + 20) { paper.splice(i, 1); continue; }
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(1, Math.cos(p.f)); c.fillStyle = p.color;
      if (p.kind === 0) { c.beginPath(); c.arc(0, 0, p.w / 2, 0, 7); c.fill(); } else c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      c.restore();
    }
  }

  function trace(pts) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); }

  loop = requestAnimationFrame(scene);
  return closed;
}

/** Moves an element between its own place and another one on the screen: from there, or `away` to there. */
async function fly(el, own, other, ms, away = false) {
  const there = { transformOrigin: '0 0', transform: `translate(${other.left - own.left}px, ${other.top - own.top}px) scale(${other.width / own.width}, ${other.height / own.height})` };
  const here = { transformOrigin: '0 0', transform: 'none' };
  await el.animate(away ? [here, there] : [there, here], { duration: ms, easing: 'cubic-bezier(.3, .1, .1, 1)' }).finished;
}

// ---------- polygons ----------

function area(p) { let s = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; } return Math.abs(s) / 2; }

/** The part of a polygon that lies below a horizontal line. */
function below(p, y) {
  const res = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], inA = a[1] >= y, inB = b[1] >= y;
    if (inA) res.push(a);
    if (inA !== inB) res.push([a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y]);
  }
  return res;
}

/** The height at which a level surface encloses a given area. */
function levelFor(p, wanted) {
  let lo = Math.min(...p.map(q => q[1])), hi = Math.max(...p.map(q => q[1]));
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (area(below(p, m)) > wanted) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function center(p) { return { x: p.reduce((s, q) => s + q[0], 0) / p.length, y: p.reduce((s, q) => s + q[1], 0) / p.length }; }
