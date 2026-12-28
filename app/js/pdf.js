// Writes the hours report as a PDF: A4 pages, embedded Hebrew font, selectable text. No library.
import { totals, num, toAcademic, toMinutes, weekday, slashDate, isoDay, clock, roundingNote } from './hours.js';
import { baseOf, levels, visual } from './bidi.js';

const W = 595.28, H = 841.89, M = 40, FULL = W - 2 * M;
const INK = '#1b1b1b', SOFT = '#5a574c', RULE = '#d8cfa6', YELLOW = '#f5c400';
const points = s => Array.from(s, c => c.codePointAt(0));
const f = v => String(Math.round(v * 100) / 100);
const hex = (v, n = 4) => v.toString(16).toUpperCase().padStart(n, '0');
const utf16 = s => Array.from({ length: s.length }, (_, i) => hex(s.charCodeAt(i))).join('');
const rgb = c => [1, 3, 5].map(i => f(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ');
const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);

async function squeeze(data) {
  try { return { data: new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), filter: ' /Filter /FlateDecode' }; } catch { return { data, filter: '' }; }
}

/** Reads the parts of a TrueType file that a PDF needs: letter to glyph, and glyph widths. */
export class Face {
  constructor(buffer, name, weight) {
    this.file = new Uint8Array(buffer); this.name = name; this.weight = weight; this.used = new Map();
    const d = new DataView(buffer), at = {};
    for (let i = 0, n = d.getUint16(4); i < n; i++) at[String.fromCharCode(...this.file.subarray(12 + i * 16, 16 + i * 16))] = d.getUint32(20 + i * 16);
    const em = d.getUint16(at.head + 18), k = 1000 / em, short = p => Math.round(d.getInt16(p) * k);
    this.box = [36, 38, 40, 42].map(o => short(at.head + o));
    this.ascent = short(at.hhea + 4); this.descent = short(at.hhea + 6); this.cap = short(at['OS/2'] + 88);
    const long = d.getUint16(at.hhea + 34);
    this.width = g => d.getUint16(at.hmtx + 4 * Math.min(g, long - 1)) * k;
    this.glyphs = new Map();
    for (let i = 0, n = d.getUint16(at.cmap + 2); i < n; i++) {
      const t = at.cmap + d.getUint32(at.cmap + 8 + i * 8);
      if (d.getUint16(t) !== 4) continue;
      const seg = d.getUint16(t + 6) / 2, ends = t + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
      for (let s = 0; s < seg; s++) {
        const a = d.getUint16(starts + s * 2), b = d.getUint16(ends + s * 2), delta = d.getUint16(deltas + s * 2), r = d.getUint16(ranges + s * 2);
        for (let c = a; c <= b && c < 0xffff; c++) { let g = r ? d.getUint16(ranges + s * 2 + r + (c - a) * 2) : c; if (g || !r) g = (g + delta) & 0xffff; if (g) this.glyphs.set(c, g); }
      }
    }
  }

  /** Vowel points and other scripts need shaping that this writer does not do. */
  can(cps) { return cps.every(c => this.glyphs.has(c) && !(c >= 0x591 && c <= 0x5c7 && c !== 0x5be)); }
  measure(cps, size) { return cps.reduce((s, c) => s + this.width(this.glyphs.get(c) ?? 0), 0) * size / 1000; }
  encode(cps) { return cps.map(c => { const g = this.glyphs.get(c) ?? 0; this.used.set(g, c); return hex(g); }).join(''); }
}

// ---------- text ----------

/** Lines the browser has to draw for us, such as emoji or Arabic, go in as small pictures. */
const brush = () => { try { return document.createElement('canvas').getContext('2d', { willReadFrequently: true }); } catch { return null; } };
const fontOf = (face, px) => `${face.weight} ${px}px Heebo, "Segoe UI Emoji", "Noto Color Emoji", "Apple Color Emoji", sans-serif`;

/** Breaks text into lines no wider than `width`. Each line knows its own width and how it is drawn. */
export function wrap(text, face, size, width, pen = null, forced = null) {
  const lines = [];
  for (const par of String(text).split('\n')) {
    let cps = points(par.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, c => (c === '\t' ? ' ' : c === '\u200d' ? c : '')).trimEnd());
    let picture = !face.can(cps);
    if (picture && !pen) { cps = cps.map(c => (face.can([c]) ? c : 0x3f)); picture = false; }
    const base = forced ?? baseOf(cps), str = a => String.fromCodePoint(...a);
    if (picture) pen.font = fontOf(face, 100);
    const measure = a => (picture ? pen.measureText(str(a)).width * size / 100 : face.measure(a, size));
    const lv = picture ? null : levels(cps, base);
    const push = (a, b) => { while (b > a && cps[b - 1] === 0x20) b--; const part = cps.slice(a, b); lines.push({ face, size, base, picture, text: str(part), w: measure(part), out: picture ? null : visual(part, lv.slice(a, b), base) }); };
    let from = 0, good = 0;
    for (let i = 0; i < cps.length; i++) {
      if (cps[i] !== 0x20 && measure(cps.slice(from, i + 1)) > width && i > from) {
        const cut = good > from ? good : i;
        push(from, cut);
        from = cut; while (cps[from] === 0x20) from++;
        good = from; i = Math.max(from, cut) - 1;
        continue;
      }
      if (cps[i] === 0x20 || cps[i] === 0x2d || cps[i] === 0x5be || cps[i] === 0x2f || cps[i] === 0x2013) good = i + 1;
    }
    push(from, cps.length);
  }
  return lines;
}

// ---------- the report ----------

/** @param {object} state saved state @param {Array} reports oldest first @param {{regular: ArrayBuffer, bold: ArrayBuffer}} fonts */
export async function buildPdf(state, reports, { name = '', now = new Date(), fonts }) {
  const plain = new Face(fonts.regular, 'Heebo-Regular', 400), heavy = new Face(fonts.bold, 'Heebo-ExtraBold', 800), pen = brush();
  const pages = [], pictures = [];
  let ops = [], y = 0;
  const page = () => { ops = []; pages.push(ops); y = M; };
  const fill = (color, x, top, w, h) => ops.push(`${rgb(color)} rg ${f(x)} ${f(H - top - h)} ${f(w)} ${f(h)} re f`);
  const rule = (color, top, weight, x = M, w = FULL) => fill(color, x, top - weight / 2, w, weight);

  /** Draws one measured line with its baseline at `top`. */
  const put = (line, x, top, color = INK) => {
    if (!line.text) return;
    if (line.picture) { pictures.push({ ops, at: ops.length, line, x, top, color }); ops.push(''); return; }
    ops.push(`/Span <</ActualText <FEFF${utf16(line.text)}>>> BDC BT /${line.face === heavy ? 'B' : 'R'} ${f(line.size)} Tf ${rgb(color)} rg ${f(x)} ${f(H - top)} Td <${line.face.encode(line.out)}> Tj ET EMC`);
  };
  const one = (text, face, size, base) => wrap(text, face, size, 1e6, pen, base)[0];
  const right = (text, face, size, x, top, color, base) => { const l = one(text, face, size, base); put(l, x - l.w, top, color); return l.w; };
  const left = (text, face, size, x, top, color, base) => put(one(text, face, size, base), x, top, color);

  // ---------- head of the first page ----------
  const t = totals(state), R = W - M;
  page();
  y = 58;
  right('דוח שעות התנדבות', heavy, 26, R, y);
  left(`הופק ב־${slashDate(isoDay(now))}`, plain, 10, M, y, SOFT);
  for (const [label, value] of [['שם', name], ['התנדבות', state.name]].filter(([, v]) => v)) {
    y += 23;
    const w = right(`${label}:`, plain, 14, R, y, SOFT) + 6;
    wrap(value, heavy, 14, FULL - w, pen).slice(0, 2).forEach((l, i) => { if (i) y += 18; put(l, R - w - l.w, y); });
  }
  y += 20;
  fill(YELLOW, M, y, FULL, 66);
  const big = right(num(t.done), heavy, 40, R - 16, y + 47);
  right(`מתוך ${num(t.goal)}`, heavy, 14, R - 26 - big, y + 29);
  right('שעות אקדמיות', heavy, 14, R - 26 - big, y + 47);
  [['דווחו באפליקציה', num(t.reported)], ['נעשו לפני כן', num(t.initial)], t.over > 0 ? ['מעבר ליעד', num(t.over)] : ['נותרו עד היעד', num(t.left)]].forEach(([label, value], i) => {
    left(value, heavy, 11, M + 16, y + 21 + i * 16, INK, 'ltr');
    right(label, plain, 11, M + 156, y + 21 + i * 16);
  });
  y += 66 + 18;
  right('שעה אקדמית אחת היא 45 דקות.', plain, 9.5, R, y, SOFT);
  y += 12;

  // ---------- table ----------
  const has = k => reports.some(r => r[k]);
  const columns = [['תאריך', 66, 0], ['שעות אקדמיות', 76, 0], ['זמן רגיל', 78, 0], has('subject') && ['נושא', 98, 1], has('place') && ['מקום', 82, 1], has('notes') && ['הערות', 115, 1.3]].filter(Boolean);
  const spare = FULL - columns.reduce((s, c) => s + c[1], 0), share = columns.reduce((s, c) => s + c[2], 0) || columns.length;
  let edge = R;
  for (const c of columns) { c[1] += spare * ((share === columns.length && !columns.some(x => x[2]) ? 1 : c[2]) / share); c.right = edge; edge -= c[1]; }
  const PAD = 7, LINE = 13, BOTTOM = H - 58;
  const header = () => {
    fill(INK, M, y, FULL, 24);
    for (const [i, c] of columns.entries()) { const l = one(c[0], heavy, 9.5); put(l, i === 1 ? c.right - (c[1] + l.w) / 2 : c.right - PAD - l.w, y + 16, '#ffffff'); }
    y += 24;
  };
  const cells = r => {
    const span = `${clock(r.minutes ?? toMinutes(r.hours))} שעות`, note = roundingNote(r), small = (s, base) => wrap(s, plain, 8.5, 1e6, pen, base).map(l => ({ ...l, color: SOFT }));
    const date = r.date ? [...wrap(slashDate(r.date), plain, 9.5, 1e6, pen, 'ltr'), ...small(weekday(r.date))] : wrap('ללא תאריך', plain, 9.5, 1e6, pen);
    const time = r.mode === 'window' ? [...wrap(`${r.start}–${r.end}`, plain, 9.5, 1e6, pen, 'ltr'), ...small(span)] : wrap(span, plain, 9.5, 1e6, pen);
    if (note) time.push(...small(note));
    const text = (k, i) => (r[k] ? wrap(r[k], plain, 9.5, columns[i][1] - 2 * PAD, pen) : []);
    let i = 3;
    return [date, wrap(num(r.hours), heavy, 12, 1e6, pen, 'ltr'), time, ...['subject', 'place', 'notes'].filter(has).map(k => text(k, i++))];
  };
  // The sums close the table, so the big number at the top can be checked.
  const sum = toAcademic(reports.reduce((s, r) => s + toMinutes(r.hours), 0));
  const closing = [['סך הדיווחים', sum], ...(t.initial ? [['לפני הדיווחים', t.initial]] : []), ['סך הכול', t.done]], ending = closing.length * 24 + 4;
  header();
  for (const r of reports) {
    let row = cells(r), top = true;
    // The last report goes along with the sums, so they never sit on a page of their own.
    const height = Math.max(...row.map(c => c.length)) * LINE + 10;
    if (r === reports.at(-1) && y + height + ending > BOTTOM && y + height <= BOTTOM) { page(); header(); }
    while (row.some(c => c.length)) {
      const tall = Math.max(...row.map(c => c.length)), room = Math.floor((BOTTOM - y - 10) / LINE);
      if (room < Math.min(tall, 4)) { page(); header(); continue; }
      const n = Math.min(tall, room);
      if (top) rule(RULE, y, 0.8);
      row.forEach((c, i) => c.slice(0, n).forEach((l, j) => put(l, i === 1 ? columns[i].right - (columns[i][1] + l.w) / 2 : columns[i].right - PAD - l.w, y + 15 + j * LINE, l.color)));
      y += n * LINE + 10; top = false;
      row = row.map(c => c.slice(n));
    }
  }
  if (!reports.length) { right('עוד אין דיווחים.', plain, 10, R - PAD, y + 17, SOFT); y += 26; }

  if (y + ending > BOTTOM) { page(); y += 6; }
  closing.forEach(([label, value], i) => {
    const end = i === closing.length - 1;
    if (end) fill(YELLOW, M, y, FULL, 26); else rule(i ? RULE : INK, y, i ? 0.8 : 1.4);
    right(label, heavy, end ? 12 : 10.5, R - PAD, y + 17);
    const l = one(num(value), heavy, end ? 14 : 12, 'ltr');
    // The label can be longer than the date column, so the sums sit in the hours column or beside the label.
    const lw = one(label, heavy, end ? 12 : 10.5).w, c = columns[1], x = c.right - (c[1] + l.w) / 2;
    put(l, Math.min(x, R - PAD - lw - 12 - l.w), y + 18);
    y += 24;
  });

  // Later pages say whose hours these are and where. What does not fit is shortened, the longer name first.
  const about = [name, state.name].filter(Boolean).map(x => Array.from(x)), full = about.map(x => x.length);
  const whose = () => one(about.map((x, i) => x.join('').trimEnd() + (x.length < full[i] ? '…' : '')).join(' · '), plain, 8.5);
  while (about.length && whose().w > 250) about.reduce((a, b) => (b.length > a.length ? b : a)).pop();
  pages.forEach((p, i) => {
    ops = p;
    const l = one(`עמוד ${i + 1} מתוך ${pages.length}`, plain, 8.5);
    put(l, M, H - 28, SOFT);
    right('הופק באפליקציה ״בשעה טובה״', plain, 8.5, R, H - 28, SOFT);
    if (i && about.length) { const n = whose(); put(n, (W - n.w) / 2, H - 28, SOFT); }
  });

  // ---------- file ----------
  const objects = [];
  const add = body => { objects.push(body); return objects.length; };
  const stream = async (data, dict = '') => { const s = await squeeze(typeof data === 'string' ? bytes(data) : data); return [`<<${dict} /Length ${s.data.length}${s.filter}>>\nstream\n`, s.data, '\nendstream']; };

  const images = [];
  for (const p of pictures) {
    const img = await photograph(p.line, p.color);
    if (!img) continue;
    const mask = add(await stream(img.alpha, `/Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceGray /BitsPerComponent 8`));
    const id = add(await stream(img.rgb, `/Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ${mask} 0 R`));
    images.push(id);
    p.ops[p.at] = `/Span <</ActualText <FEFF${utf16(p.line.text)}>>> BDC q ${f(img.w / img.k)} 0 0 ${f(img.h / img.k)} ${f(p.x - img.pad / img.k)} ${f(H - p.top - (img.h - img.base) / img.k)} cm /I${id} Do Q EMC`;
  }

  const fontIds = {};
  for (const [key, face] of [['R', plain], ['B', heavy]]) {
    const file = add(await stream(face.file, `/Length1 ${face.file.length}`)), full = `BSHATV+${face.name}`, used = [...face.used].sort((a, b) => a[0] - b[0]);
    const about = add(`<</Type /FontDescriptor /FontName /${full} /Flags 4 /FontBBox [${face.box.join(' ')}] /ItalicAngle 0 /Ascent ${face.ascent} /Descent ${face.descent} /CapHeight ${face.cap} /StemV ${face.weight / 5} /FontFile2 ${file} 0 R>>`);
    const kid = add(`<</Type /Font /Subtype /CIDFontType2 /BaseFont /${full} /CIDSystemInfo <</Registry (Adobe) /Ordering (Identity) /Supplement 0>> /FontDescriptor ${about} 0 R /DW 500 /W [${used.map(([g]) => `${g} [${f(face.width(g))}]`).join(' ')}] /CIDToGIDMap /Identity>>`);
    const maps = [];
    for (let i = 0; i < used.length; i += 100) { const part = used.slice(i, i + 100); maps.push(`${part.length} beginbfchar\n${part.map(([g, c]) => `<${hex(g)}> <${utf16(String.fromCodePoint(c))}>`).join('\n')}\nendbfchar`); }
    const map = add(await stream(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${maps.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`));
    fontIds[key] = add(`<</Type /Font /Subtype /Type0 /BaseFont /${full} /Encoding /Identity-H /DescendantFonts [${kid} 0 R] /ToUnicode ${map} 0 R>>`);
  }
  const res = add(`<</Font <</R ${fontIds.R} 0 R /B ${fontIds.B} 0 R>>${images.length ? ` /XObject <<${images.map(i => `/I${i} ${i} 0 R`).join(' ')}>>` : ''}>>`);
  const bodies = [];
  for (const p of pages) bodies.push(add(await stream(p.join('\n'))));
  const tree = objects.length + pages.length + 1;
  const kids = bodies.map(b => add(`<</Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${res} 0 R /Contents ${b} 0 R>>`));
  add(`<</Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length}>>`);
  const root = add(`<</Type /Catalog /Pages ${tree} 0 R /Lang (he-IL) /ViewerPreferences <</Direction /R2L /DisplayDocTitle true>>>>`);
  const p2 = v => String(v).padStart(2, '0'), title = ['דוח שעות התנדבות', state.name, name].filter(Boolean).join(' - ');
  const info = add(`<</Title <FEFF${utf16(title)}> /Creator <FEFF${utf16('בשעה טובה')}> /CreationDate (D:${now.getUTCFullYear()}${p2(now.getUTCMonth() + 1)}${p2(now.getUTCDate())}${p2(now.getUTCHours())}${p2(now.getUTCMinutes())}${p2(now.getUTCSeconds())}Z)>>`);

  const parts = [Uint8Array.of(...bytes('%PDF-1.7\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10)], offsets = [];
  let length = parts[0].length;
  const write = x => { const b = typeof x === 'string' ? bytes(x) : x; parts.push(b); length += b.length; };
  objects.forEach((o, i) => { offsets.push(length); write(`${i + 1} 0 obj\n`); (Array.isArray(o) ? o : [o]).forEach(write); write('\nendobj\n'); });
  const start = length;
  write(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${objects.length + 1} /Root ${root} 0 R /Info ${info} 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Draws a line with the browser's own fonts and returns its pixels. */
async function photograph(line, color) {
  const c = brush();
  if (!c) return null;
  const k = 5, pad = 10, w = Math.max(1, Math.ceil(line.w * k)) + pad * 2, h = Math.ceil(line.size * k * 1.7), base = Math.round(line.size * k * 1.2);
  c.canvas.width = w; c.canvas.height = h;
  c.font = fontOf(line.face, line.size * k); c.direction = line.base; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = color;
  c.fillText(line.text, pad, base);
  const px = c.getImageData(0, 0, w, h).data, rgbOut = new Uint8Array(w * h * 3), alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { rgbOut[i * 3] = px[i * 4]; rgbOut[i * 3 + 1] = px[i * 4 + 1]; rgbOut[i * 3 + 2] = px[i * 4 + 2]; alpha[i] = px[i * 4 + 3]; }
  return { w, h, k, pad, base, rgb: rgbOut, alpha };
}
