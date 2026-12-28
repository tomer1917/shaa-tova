// Small building blocks: elements, icons, toast, confirm.

const SVG = 'http://www.w3.org/2000/svg';

/** h('button', { class: 'cta', onclick: fn }, 'טקסט'). Text always goes in as text, never as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'hidden') el[k] = Boolean(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = {
  settings: 'M4 7.5h8M18 7.5h2M4 16.5h2M12 16.5h8M18 7.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12 16.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  back: 'M5 12h14M13 6l6 6-6 6',
  down: 'M6 9.5l6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  share: 'M12 15V3.5M8 7l4-4 4 4M8 10.5H5.5v10h13v-10H16',
  dots: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  addHome: 'M5 4.5h14a.5.5 0 0 1 .5.5v14a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5ZM12 8.5v7M8.5 12h7',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10.5 11v5M13.5 11v5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  compass: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM15.5 8.5l-2 5-5 2 2-5 5-2Z',
};

export function icon(name, size = 24) {
  const svg = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'dots' || name === 'more' ? 3.4 : 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  p.setAttribute('d', ICONS[name]);
  svg.append(p);
  return svg;
}

/** Right to left as soon as there is one Hebrew letter, also when a Latin word comes first. The PDF goes by the same rule. */
export const dirOf = text => (/\p{L}/u.test(text) && !/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(text) ? 'ltr' : 'rtl');
export const dirDefault = input => { input.dir = dirOf(input.value); };

/** Says what is wrong right under the field it is about, where the keyboard cannot cover it, and leads there. */
export function complain(problem, [text, field]) {
  problem.textContent = text;
  problem.hidden = false;
  field.closest('.gauge-row, .line, .field').after(problem);
  field.setAttribute('aria-invalid', 'true');
  field.addEventListener('input', () => field.removeAttribute('aria-invalid'), { once: true });
  field.focus();
  problem.scrollIntoView({ block: 'nearest' });
}

/** A name inside a sentence. The invisible marks keep a Latin name in its own order and the numbers after it in theirs. */
export const named = text => (dirOf(text) === 'ltr' ? `\u200e${text}\u200e\u200f` : `${text}\u200f`);

/** Numbers and times keep their own left-to-right order inside Hebrew text. */
export const ltr = text => h('bdi', { dir: 'ltr' }, text);

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- toast ----------

let toastTimer = 0;
// Screen readers announce changes in a region that was already on the page, not a region that appears with its text.
const spoken = h('div', { class: 'sr', role: 'status' });
document.body.append(spoken);

/** Tells screen readers about a change that is only visible elsewhere on the page. */
export function say(message) {
  spoken.textContent = '';
  setTimeout(() => { spoken.textContent = message; }, 60);
}

export function toast(message, { action, onAction, ms = 4200 } = {}) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const close = () => { clearTimeout(toastTimer); box.remove(); };
  const box = h('div', { class: 'toast' }, h('span', {}, message),
    action && h('button', { type: 'button', onclick: () => { close(); onAction(); } }, action));
  box.addEventListener('click', e => { if (!e.target.closest('button')) close(); });
  document.body.append(box);
  say(message);
  toastTimer = setTimeout(close, action ? Math.max(ms, 7000) : ms);
}

// ---------- confirm ----------

/** Resolves true only when the person presses the confirming button. The keyboard starts on the harmless one. */
export function confirmBox({ title, text, yes, no, danger = false }) {
  return new Promise(resolve => {
    let answer = false;
    const stay = h('button', { type: 'button', class: 'btn', onclick: () => box.close() }, no);
    const box = h('dialog', { class: 'confirm', 'aria-labelledby': 'confirm-title' },
      h('h2', { id: 'confirm-title' }, title), text && h('p', {}, text),
      h('div', { class: 'confirm-actions' },
        h('button', { type: 'button', class: danger ? 'btn btn-danger' : 'btn btn-ink', onclick: () => { answer = true; box.close(); } }, yes), stay));
    box.addEventListener('click', e => { if (e.target === box) box.close(); });
    box.addEventListener('close', () => { box.remove(); resolve(answer); });
    document.body.append(box);
    box.showModal();
    stay.focus();
  });
}
