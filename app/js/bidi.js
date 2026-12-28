// Puts mixed Hebrew, English and numbers in the order the eye sees them, by the Unicode bidirectional
// algorithm (UAX #9). PDF needs this because it draws letters one by one from left to right.
// Explicit embedding characters are not supported; nobody types them into a form.

const MIRROR = new Map([...'()[]{}<>«»‹›≤≥'].map((c, i, a) => [c.codePointAt(0), a[i ^ 1].codePointAt(0)]));
const OPEN = new Map([[40, 41], [91, 93], [123, 125]]), CLOSE = new Map([...OPEN].map(([a, b]) => [b, a]));

function kind(c) {
  if (c >= 0x30 && c <= 0x39) return 'EN';
  if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)) return 'L';
  if ((c >= 0x591 && c <= 0x5bd) || c === 0x5bf || c === 0x5c1 || c === 0x5c2 || c === 0x5c4 || c === 0x5c5 || c === 0x5c7 || (c >= 0x300 && c <= 0x36f) || (c >= 0xfe00 && c <= 0xfe0f)) return 'NSM';
  if ((c >= 0x590 && c <= 0x8ff) || (c >= 0xfb1d && c <= 0xfdff) || (c >= 0xfe70 && c <= 0xfeff) || c === 0x200f) return 'R';
  if (c === 0x20 || c === 9 || (c >= 0x2000 && c <= 0x200a) || c === 0x3000) return 'WS';
  if (c === 0x2b || c === 0x2d || c === 0x2212) return 'ES';
  if (c === 0x2c || c === 0x2e || c === 0x2f || c === 0x3a || c === 0xa0 || c === 0x202f || c === 0x2044) return 'CS';
  if ((c >= 0x23 && c <= 0x25) || (c >= 0xa2 && c <= 0xa5) || c === 0xb0 || c === 0xb1 || (c >= 0x20a0 && c <= 0x20cf) || (c >= 0x2030 && c <= 0x2034) || c === 0x2213) return 'ET';
  if (c === 0xb2 || c === 0xb3 || c === 0xb9 || (c >= 0x2070 && c <= 0x2089)) return 'EN';
  if (c < 0x41 || (c >= 0x5b && c <= 0x60) || (c >= 0x7b && c <= 0xa9) || (c >= 0xab && c <= 0xb4) || (c >= 0xb6 && c <= 0xb9) || (c >= 0xbb && c <= 0xbf) || c === 0xd7 || c === 0xf7) return 'ON';
  if ((c >= 0x2010 && c <= 0x2bff && c !== 0x2071 && c !== 0x207f) || (c >= 0x1f000 && c <= 0x1faff)) return 'ON';
  return 'L';
}

/** Direction of a paragraph. One Hebrew letter is enough for right to left, so a Latin word at the start does not turn the line around. */
export function baseOf(cps, fallback = 'rtl') {
  const kinds = cps.map(kind);
  return kinds.includes('R') ? 'rtl' : kinds.includes('L') ? 'ltr' : fallback;
}

/** An embedding level for every character of one paragraph. */
export function levels(cps, base) {
  const n = cps.length, e = base === 'rtl' ? 1 : 0, sos = e ? 'R' : 'L', t = cps.map(kind);
  for (let i = 0; i < n; i++) if (t[i] === 'NSM') t[i] = i ? t[i - 1] : sos;                                            // W1
  for (let i = 1; i < n - 1; i++) if ((t[i] === 'ES' || t[i] === 'CS') && t[i - 1] === 'EN' && t[i + 1] === 'EN') t[i] = 'EN';   // W4
  for (let i = 0; i < n; i++) {                                                                                            // W5
    if (t[i] !== 'ET') continue;
    let j = i;
    while (j < n && t[j] === 'ET') j++;
    if ((i && t[i - 1] === 'EN') || (j < n && t[j] === 'EN')) t.fill('EN', i, j);
    i = j - 1;
  }
  for (let i = 0; i < n; i++) if (t[i] === 'ES' || t[i] === 'ET' || t[i] === 'CS') t[i] = 'ON';                             // W6
  for (let i = 0, strong = sos; i < n; i++) { if (t[i] === 'L' || t[i] === 'R') strong = t[i]; else if (t[i] === 'EN' && strong === 'L') t[i] = 'L'; }   // W7

  const side = k => (k === 'EN' ? 'R' : k === 'L' || k === 'R' ? k : null), own = sos, other = e ? 'L' : 'R';
  const pairs = [], stack = [];                                                                                            // N0
  for (let i = 0; i < n; i++) {
    if (t[i] !== 'ON') continue;
    if (OPEN.has(cps[i])) stack.push(i);
    else if (CLOSE.has(cps[i])) for (let s = stack.length - 1; s >= 0; s--) if (cps[stack[s]] === CLOSE.get(cps[i])) { pairs.push([stack[s], i]); stack.length = s; break; }
  }
  for (const [a, b] of pairs.sort((p, q) => p[0] - q[0])) {
    let found = null;
    for (let i = a + 1; i < b; i++) { const s = side(t[i]); if (s === own) { found = own; break; } if (s === other) found = other; }
    if (found === other) { let before = sos; for (let i = a - 1; i >= 0; i--) { const s = side(t[i]); if (s) { before = s; break; } } found = before === other ? other : own; }
    if (found) t[a] = t[b] = found;
  }
  for (let i = 0; i < n; i++) {                                                                                            // N1, N2
    if (side(t[i])) continue;
    let j = i;
    while (j < n && !side(t[j])) j++;
    const l = i ? side(t[i - 1]) : sos, r = j < n ? side(t[j]) : sos;
    t.fill(l === r ? l : own, i, j);
    i = j - 1;
  }
  return t.map(k => (e ? (k === 'R' ? 1 : 2) : k === 'L' ? 0 : k === 'R' ? 1 : 2));                                        // I1, I2
}

/** One line in visual order, left to right, with brackets turned where needed. */
export function visual(cps, lv, base) {
  const e = base === 'rtl' ? 1 : 0, line = cps.map((c, i) => ({ c, l: lv[i] }));
  for (let i = line.length - 1; i >= 0 && kind(line[i].c) === 'WS'; i--) line[i].l = e;                                    // L1
  const top = Math.max(0, ...line.map(x => x.l));
  for (let l = top; l > 0; l--) for (let i = 0; i < line.length; i++) {                                                   // L2
    if (line[i].l < l) continue;
    let j = i;
    while (j < line.length && line[j].l >= l) j++;
    line.splice(i, j - i, ...line.slice(i, j).reverse());
    i = j;
  }
  return line.map(x => (x.l % 2 ? MIRROR.get(x.c) ?? x.c : x.c));                                                          // L4
}
