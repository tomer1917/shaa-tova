// First run: two numbers, and the aquarium answers while they are typed.
import { h } from './ui.js';
import { parseNumber } from './hours.js';
import { LIMITS } from './store.js';
import { canSuggestInstall, isIOS, keepData } from './platform.js';
import { pickBackup } from './settings.js';

export function welcome(app) {
  const read = () => {
    const x = initial.value.trim() === '' ? 0 : parseNumber(initial.value), y = parseNumber(goal.value);
    return { x, y, xBad: x === null || x > LIMITS.hours, yBad: y === null || y <= 0 || y > LIMITS.hours };
  };
  const preview = () => {
    const { x, y, xBad, yBad } = read();
    app.tank.glide(xBad || yBad ? { goal: 1, initial: 0, reports: [] } : { goal: y, initial: x, reports: [] }, { marks: !yBad });
    problem.hidden = true;
  };
  const number = (id, value, hint) => h('input', { id, class: 'gauge', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', maxlength: 7, value, placeholder: hint, oninput: preview, onfocus: e => e.target.select(), 'aria-describedby': 'academic-note' });
  const initial = number('initial', '', '0'), goal = number('goal', '', '80');
  const problem = h('p', { class: 'error', role: 'alert', hidden: true });

  const submit = e => {
    e.preventDefault();
    const { x, y, xBad, yBad } = read();
    if (xBad || yBad) {
      problem.textContent = yBad ? 'חסר יעד. צריך מספר גדול מאפס, למשל 80.' : 'צריך מספר, למשל 12 או 7.5.';
      problem.hidden = false;
      (yBad ? goal : initial).focus();
      return;
    }
    if (!app.attempt(() => app.store.setup({ initial: x, goal: y }))) return;
    keepData();
    document.activeElement?.blur();
    // On iPhone, Safari may clear the data of sites that were not visited for a week, so this comes first.
    if (isIOS && canSuggestInstall()) app.go('install', { first: true }); else app.render();
  };

  const el = h('section', { class: 'leaf task welcome' },
    h('h1', { class: 'title', tabindex: -1 }, 'בשעה טובה'),
    h('p', { class: 'lead' }, 'כל שעת התנדבות היא עוד מים באקווריום.'),
    app.blocked && h('p', { class: 'error' }, 'הדפדפן חוסם שמירה, ולכן השעות יימחקו בסגירה. כדאי לצאת ממצב גלישה פרטית.'),
    h('div', { class: 'tank-slot' }, app.tank.el),
    h('form', { novalidate: true, onsubmit: submit },
      h('div', { class: 'gauges' },
        h('div', { class: 'gauge-row' }, h('label', { for: 'initial' }, 'כבר עשיתי'), initial, h('span', {}, 'שעות אקדמיות')),
        h('div', { class: 'gauge-row' }, h('label', { for: 'goal' }, 'מתוך יעד של'), goal, h('span', {}, 'שעות אקדמיות'))),
      problem,
      h('p', { class: 'note', id: 'academic-note' }, h('b', {}, 'שעה אקדמית אחת היא 45 דקות.'), ' הכול נשמר רק בטלפון הזה.'),
      h('div', { class: 'save-bar' }, h('button', { class: 'cta', type: 'submit' }, 'להתחיל'),
        h('button', { type: 'button', class: 'link', onclick: () => pickBackup(app) }, 'יש לי קובץ גיבוי'))));
  return { el, board: 'home', shown() { app.tank.tank.dress('day'); app.tank.tank.resize(); app.tank.show({ goal: 1, initial: 0, reports: [] }, { marks: false }); }, leave() { app.tank.tank.stop(); } };
}
