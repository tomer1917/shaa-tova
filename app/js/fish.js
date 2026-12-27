// Ten species, one for each level. Every fish is a list of flat shapes facing right in a box
// about 100 units long, centered on 0,0. The same shapes draw on canvas and as inline SVG.

import { toMinutes, toAcademic } from './hours.js';

// Shape: [part, fill, path, stroke, strokeWidth]. Parts "tail" and "fin" move around their pivot.
export const SPECIES = [
  {
    id: 'guppy', name: 'גופי', size: 0.74, tail: -13, fin: [4, -10], tint: '#f07818',
    shapes: [
      ['tail', '#f07818', 'M-12 0C-20-11-34-28-50-27C-43-13-43 13-50 27C-34 28-20 11-12 0Z'],
      ['tail', '#ffd400', 'M-20 0C-27-7-35-15-43-17C-39-7-39 7-43 17C-35 15-27 7-20 0Z'],
      ['fin', '#f07818', 'M12-11C6-24-8-29-18-25C-12-18-10-12-8-7Z'],
      ['body', '#ffe98a', 'M42 1C35-13 12-16-15-5L-15 5C12 16 34 13 42 1Z'],
      ['body', '#f07818', 'M6-9.6C2-4 2 5 6 10.8L-1 9.6C-5 4-5-3-1-9.4Z'],
    ],
    eye: [29, -3, 5],
  },
  {
    id: 'neon', name: 'נאון', size: 0.7, tail: -20, fin: [2, -10], tint: '#19b5e8',
    shapes: [
      ['tail', '#ff8f7d', 'M-18 0C-27-7-37-18-48-18C-42-8-42 8-48 18C-37 18-27 7-18 0Z'],
      ['fin', '#ff8f7d', 'M8-11C3-20-6-22-13-19L-9-8Z'],
      ['body', '#f4f7ff', 'M45 0C36-13 10-16-21-4.5L-21 4.5C10 15 36 12 45 0Z'],
      ['body', '#35d3ff', 'M40-5C20-15-4-11-21-4.5L-21-.5C0-4.5 20-5.5 43-1.5Z'],
      ['body', '#ef3f23', 'M14 2C2 1-10 1-21 1.5L-21 4.5C-8 9.5 4 11.6 14 11Z'],
    ],
    eye: [32, -2.5, 4.6],
  },
  {
    id: 'goldfish', name: 'דג זהב', size: 0.92, tail: -18, fin: [2, 8], tint: '#ff9a1f',
    shapes: [
      ['tail', '#ff7417', 'M-16 0C-25-18-42-33-60-27C-52-17-47-8-42 0C-48 7-53 16-59 28C-42 32-25 17-16 0Z'],
      ['tail', '#ffb648', 'M-22 0C-30-11-40-20-50-20C-44-12-38-6-34 0C-39 6-44 13-49 21C-39 20-30 11-22 0Z'],
      ['body', '#ff7417', 'M20-18C12-37-10-39-23-29C-17-22-14-17-12-12Z'],
      ['body', '#ff9a1f', 'M43 2C37-17 14-26-8-17C-15-14-19-8-20-1C-19 7-15 12-8 16C13 26 37 20 43 2Z'],
      ['body', '#ffd58a', 'M41 7C35 19 12 25-8 16C-3 9 18 3 41 7Z'],
      ['fin', '#ff7417', 'M10 7C7 18-3 25-14 22C-11 14-6 8 0 5Z'],
    ],
    eye: [27, -4, 5.6],
  },
  {
    id: 'clown', name: 'דג ליצן', size: 0.84, tail: -21, fin: [8, 1], tint: '#ff6a13',
    shapes: [
      ['tail', '#ff6a13', 'M-19 0C-25-13-37-19-46-13C-51-5-51 5-46 13C-37 19-25 13-19 0Z', '#1b1b1b', 2.6],
      ['body', '#ff6a13', 'M20-17C11-30-6-30-17-21L-13-11Z', '#1b1b1b', 2.6],
      ['body', '#ff6a13', 'M6 18C1 28-9 29-17 22L-12 11Z', '#1b1b1b', 2.6],
      ['body', '#ff6a13', 'M43 0C37-18 12-25-14-13C-21-9-23-5-23 0C-23 5-21 9-14 13C12 25 37 18 43 0Z'],
      ['body', '#fff', 'M25-16.4C19-8 19 8 25 16.4L13 19.6C8 8 8-8 13-19.6Z', '#1b1b1b', 2.2],
      ['body', '#fff', 'M1-17.8C-5-7-5 7 1 17.8L-9 15C-14 6-14-6-9-15Z', '#1b1b1b', 2.2],
      ['fin', '#ffa066', 'M10 1C11 9 6 14-1 13C-3 8 0 2 5 0Z'],
    ],
    eye: [32, -4, 5],
  },
  {
    id: 'angel', name: 'סקלר', size: 0.86, tail: -12, fin: [24, 16], tint: '#ffd400',
    shapes: [
      ['tail', '#ffe98a', 'M-10 0C-18-9-31-17-43-17C-37-6-37 6-43 17C-31 17-18 9-10 0Z'],
      ['body', '#ffd400', 'M18-18C8-42-14-60-36-63C-26-46-20-26-12-9Z'],
      ['body', '#ffd400', 'M18 18C8 42-14 60-36 63C-26 46-20 26-12 9Z'],
      ['body', '#fff6cf', 'M37 1C29-20 7-27-11-12C-16-6-16 6-11 12C7 27 29 21 37 1Z'],
      ['body', '#1b1b1b', 'M7-22.6C-4-41-18-54-29-59C-21-44-15-27-9-13.6C-13-6-13 6-9 13.6C-15 27-21 44-29 59C-18 54-4 41 7 22.6C1 8 1-8 7-22.6Z'],
      ['body', '#1b1b1b', 'M25-16C20-7 20 8 25 17L18.5 19.6C13.5 8 13.5-8 18.5-19.6Z'],
      ['fin', 'none', 'M24 16C26 30 22 42 13 51', '#fff6cf', 2.4],
    ],
    eye: [28, -3, 4.6],
  },
  {
    id: 'tang', name: 'נתחן כחול', size: 0.94, tail: -27, fin: [4, 5], tint: '#4db3ff',
    shapes: [
      ['tail', '#ffd400', 'M-24 0L-50-21C-43-8-43 8-50 21Z'],
      ['body', '#2f8fe6', 'M26-19C10-34-14-33-27-17L-20-8Z'],
      ['body', '#2f8fe6', 'M20 20C8 31-12 31-25 17L-18 8Z'],
      ['body', '#4db3ff', 'M44 1C38-20 11-28-13-18C-22-13-28-5-30 0C-28 5-22 13-13 18C11 28 38 21 44 1Z'],
      ['body', '#14173f', 'M33-9C15-24-11-21-29-2L-29 2C-17 1-15 11-4 12C6 13 9 3 2-2C-4-7 12-13 33-9Z'],
      ['fin', '#ffd400', 'M12 4C10 13 2 18-6 15C-5 8-1 3 5 1Z'],
    ],
    eye: [32, -3, 4.8],
  },
  {
    id: 'puffer', name: 'אבו נפחא', size: 0.86, tail: -25, fin: [-4, 4], tint: '#a9cf3a',
    shapes: [
      ['body', '#7fa821', 'M-8-37L-3-27L-14-26ZM10-38L15-27L4-28ZM-24-27L-15-21L-24-15ZM26-28L27-17L17-23ZM-33-10L-23-9L-28 0ZM-31 13L-22 9L-24 20ZM-18 31L-13 21L-5 27ZM4 38L1 27L12 27ZM24 30L16 23L26 17Z'],
      ['tail', '#ffd400', 'M-24 0C-30-8-39-13-46-10C-49-3-49 3-46 10C-39 13-30 8-24 0Z'],
      ['body', '#b9dc4a', 'M30 0C30-17 17-30 1-30C-15-30-28-17-28 0C-28 17-15 30 1 30C17 30 30 17 30 0Z'],
      ['body', '#fff', 'M29.4 5C26 20 15 30 1 30C-14 30-25 20-27.6 5C-12 13 14 13 29.4 5Z'],
      ['body', '#7fa821', 'M-14-17a3.5 3.5 0 1 0 .1 0ZM-3-23a2.8 2.8 0 1 0 .1 0ZM-19-6a2.8 2.8 0 1 0 .1 0ZM-6-10a3.2 3.2 0 1 0 .1 0Z'],
      ['body', '#ef7f6a', 'M28 1C33-1 35 1 34.5 3.5C35 6 33 8 28 7Z'],
      ['fin', '#ffd400', 'M-2 1C-9-6-18-5-20 2C-17 9-9 10-2 6Z'],
    ],
    eye: [16, -8, 8],
  },
  {
    id: 'seahorse', name: 'סוסון ים', size: 0.92, tail: 0, fin: [-12, 2], tint: '#ff7d9c', upright: true,
    shapes: [
      ['fin', '#ffc2cf', 'M-9-10C-20-14-29-6-28 4C-24 9-15 9-9 6Z'],
      ['body', 'none', 'M-3 16C-7 30-6 44 5 46C15 47 18 35 10 32C5 31 3 36 6 38', '#ff7d9c', 7.5],
      ['body', '#ff7d9c', 'M-6-34C-15-24-16-8-10 6C-8 12-8 18-7 24L2 26C12 16 20 4 15-10C13-16 10-20 10-26Z'],
      ['body', '#ffc2cf', 'M11-19C18-10 18 4 8 15C4 10 3-8 11-19Z'],
      ['body', '#ff7d9c', 'M-8-50L-2-44L1-54L5-45L12-51L12-41C16-39 18-36 19-34L33-31C36-30 36-25 33-25L18-23C12-18 2-19-4-24C-12-30-12-40-8-50Z'],
      ['body', 'none', 'M-10-8L3-6M-9 2L4 3M-6 11L4 11', '#d9476c', 2.4],
    ],
    eye: [9, -35, 4.8],
  },
  {
    id: 'lion', name: 'זהרון', size: 1, tail: -20, fin: [2, 6], tint: '#d9431e',
    shapes: [
      ['body', 'none', 'M20-12L26-39M12-14L14-45M4-14L2-47M-4-13L-9-45M-11-11L-20-40M-17-8L-29-32', '#fff1e2', 3.2],
      ['body', '#d9431e', 'M22-12L24.6-24L13-28L12-14ZM12-14L13.4-29L2.6-30L4-14ZM4-14L2.8-30L-7-28L-4-12ZM-4-12L-7-28L-16-25L-11-10ZM-11-10L-16-26L-24-20L-17-7Z'],
      ['tail', '#fff1e2', 'M-17 1C-26-10-38-16-48-14C-53-5-53 7-48 16C-38 18-26 12-17 1Z'],
      ['tail', '#d9431e', 'M-26-6C-30-2-30 4-26 8L-31 11C-35 5-35-4-31-10ZM-37-13C-41-5-41 7-37 15L-42 16C-46 7-46-6-42-14.5Z'],
      ['body', '#fff1e2', 'M43 3C36-13 13-18-14-9C-19-6-20-2-20 1C-20 5-18 8-14 11C12 19 34 16 43 3Z'],
      ['body', '#d9431e', 'M31-9.6C27-2 27 8 31 13.4L25 15C21 8 21-4 25-12.4ZM17-14.6C12-5 12 8 17 16.4L9 16.4C5 8 5-5 9-15ZM1-14C-3-4-3 7 1 15.6L-6 13.6C-10 6-10-4-6-11.6Z'],
      ['fin', 'none', 'M8 8L4 40M4 8L-7 38M1 8L-18 33M-1 7L-27 25', '#fff1e2', 3.2],
      ['fin', '#d9431e', 'M8 6L5.6 25L-3 27L-11 24L-18 18L0 4Z'],
    ],
    eye: [33, -1, 4.8],
  },
  {
    id: 'shark', name: 'כריש', size: 1.34, tail: -40, fin: [6, 9], tint: '#9db4e8',
    shapes: [
      ['tail', '#8ba4dc', 'M-38 0C-46-11-53-25-62-30C-61-14-57-4-53 1C-57 7-59 13-59 21C-50 17-43 9-38 0Z'],
      ['body', '#8ba4dc', 'M14-13C7-27-2-36-13-38C-12-28-13-18-15-9Z'],
      ['body', '#b4c7f2', 'M52 0C42-14 14-18-12-12C-26-9-36-4-42-2L-42 3C-32 7-18 13 2 14C25 15 45 12 52 0Z'],
      ['body', '#fff', 'M51 2C44 12 25 15 2 14C-18 13-32 7-42 3C-18 5 22 7 51 2Z'],
      ['body', 'none', 'M22-6C20-3 20 1 22 4M16-7C14-3 14 1 16 4M10-7C8-3 8 1 10 4', '#6f8acb', 2.2],
      ['body', '#1b1b1b', 'M47 4.4C42 9 35 10.6 29 9.6C35 8.4 41 6.6 47 4.4Z'],
      ['fin', '#8ba4dc', 'M14 9C10 22-1 32-13 33C-11 23-7 15-1 9Z'],
    ],
    eye: [36, -4, 4.4],
  },
];

export const speciesAt = i => SPECIES[Math.max(0, Math.min(SPECIES.length - 1, i))];

// ---------- levels ----------

const STEPS = [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500];

/** Splits a goal into at most nine levels with round numbers: 80 gives 10, 20 ... 80. */
export function levelMarks(goal) {
  const fits = STEPS.filter(s => goal / s <= 9);
  const step = fits.find(s => Number.isInteger(goal / s)) ?? fits[0] ?? goal / 8;
  const marks = [];
  for (let v = step; v < goal - 1e-9; v += step) marks.push(Math.round(v * 100) / 100);
  // A last level that would be a sliver joins the one before it.
  if (marks.length && goal - marks[marks.length - 1] < step * 0.34) marks.pop();
  marks.push(goal);
  return marks;
}

/** How many levels are complete. */
export const levelOf = (done, marks) => { let n = 0; while (n < marks.length && done >= marks[n] - 1e-6) n++; return n; };

/** The species a level brings. The first is always a guppy and the goal is always the shark. */
export const speciesIndex = (level, marks) => Math.round((level * (SPECIES.length - 1)) / marks.length);

/**
 * Which fish came with what: one for each level already behind the volunteer on day one,
 * and one for each report, in the order they were written.
 */
export function population(state) {
  const marks = levelMarks(state.goal);
  const fish = [];
  let sum = toMinutes(state.initial);
  if (sum > 0) for (let l = 0; l <= levelOf(state.initial, marks); l++) fish.push({ key: `start-${l}`, species: speciesIndex(l, marks) });
  for (const r of [...state.reports].sort((a, b) => a.createdAt - b.createdAt)) {
    sum += toMinutes(r.hours);
    fish.push({ key: r.id, species: speciesIndex(levelOf(toAcademic(sum), marks), marks) });
  }
  return { marks, fish };
}

/** Too many fish would hide the water, so the tank keeps every species and then the newest. */
export function visibleFish(fish, max = 15) {
  if (fish.length <= max) return fish;
  const keep = new Set(), seen = new Set();
  for (let i = fish.length - 1; i >= 0; i--) if (!seen.has(fish[i].species)) { seen.add(fish[i].species); keep.add(i); }
  for (let i = fish.length - 1; i >= 0 && keep.size < max; i--) keep.add(i);
  return fish.filter((_, i) => keep.has(i));
}

// ---------- drawing ----------

const paths = new Map();
const pathFor = d => { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; };

/** Draws a fish at 0,0 with `length` pixels nose to tail. `wag` runs from -1 to 1. */
export function drawFish(ctx, index, length, wag = 0) {
  const sp = speciesAt(index), k = (length / 100) * sp.size;
  ctx.save();
  ctx.scale(k, k);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [part, fill, d, stroke, width] of sp.shapes) {
    ctx.save();
    if (part === 'tail') { ctx.translate(sp.tail, 0); ctx.scale(0.8 + 0.2 * Math.cos(wag * 1.6), 1); ctx.transform(1, wag * 0.16, 0, 1, 0, 0); ctx.translate(-sp.tail, 0); }
    if (part === 'fin') { ctx.translate(sp.fin[0], sp.fin[1]); ctx.rotate(wag * 0.16); ctx.translate(-sp.fin[0], -sp.fin[1]); }
    const p = pathFor(d);
    if (fill !== 'none') { ctx.fillStyle = fill; ctx.fill(p); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(p); }
    ctx.restore();
  }
  const [x, y, r] = sp.eye;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.arc(x + r * 0.22, y, r * 0.62, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + r * 0.45, y - r * 0.28, r * 0.2, 0, 7); ctx.fill();
  ctx.restore();
}

const BOX = { default: [-64, -40, 128, 80], angel: [-56, -66, 106, 132], seahorse: [-44, -58, 88, 110], puffer: [-52, -42, 92, 84], lion: [-56, -50, 104, 94], shark: [-66, -42, 122, 80] };

/** The same fish as an SVG element, for rows and headings. Decorative, so hidden from readers. */
export function fishSvg(index, height = 28, { flip = true } = {}) {
  const key = `${index}/${height}/${flip}`;
  if (!drawn.has(key)) drawn.set(key, makeFishSvg(index, height, flip));
  return drawn.get(key).cloneNode(true);
}

const drawn = new Map();
function makeFishSvg(index, height, flip) {
  const NS = 'http://www.w3.org/2000/svg', sp = speciesAt(index), box = BOX[sp.id] ?? BOX.default;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', box.join(' '));
  svg.setAttribute('height', height); svg.setAttribute('width', Math.round((height * box[2]) / box[3]));
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'fish');
  const g = document.createElementNS(NS, 'g');
  if (flip) g.setAttribute('transform', `matrix(-1 0 0 1 ${2 * box[0] + box[2]} 0)`);
  const add = (name, attrs) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); g.append(e); };
  for (const [, fill, d, stroke, width] of sp.shapes) add('path', { d, fill, ...(stroke ? { stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : {}) });
  const [x, y, r] = sp.eye;
  add('circle', { cx: x, cy: y, r, fill: '#fff' });
  add('circle', { cx: x + r * 0.22, cy: y, r: r * 0.62, fill: '#1b1b1b' });
  svg.append(g);
  return svg;
}
