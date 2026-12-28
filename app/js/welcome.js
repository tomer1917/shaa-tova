// Setting up a volunteering: a name and two numbers, and the aquarium answers while they are typed.
// The first run and every volunteering after it go through the same form.
import { h, icon, dirDefault, complain } from './ui.js';
import { parseNumber } from './hours.js';
import { LIMITS, sameName } from './store.js';
import { canSuggestInstall, isIOS, keepData } from './platform.js';
import { pickBackup } from './backup.js';

export const NAME_HINT = 'למשל: שיעורי עזר';
export const NAME_MISSING = 'חסר שם להתנדבות, למשל ״שיעורי עזר״.';
export const NAME_TAKEN = 'כבר יש התנדבות בשם הזה. צריך שם אחר.';

export const welcome = app => setup(app, true);
export const another = app => setup(app, false);

function setup(app, first) {
  const { store } = app;
  // A volunteering from before the app could hold several has no name. Now that there will be two, it needs one.
  const nameless = first ? null : store.state.counters.find(c => !c.name) ?? null;
  const dry = { goal: 1, initial: 0, reports: [] };

  const read = () => {
    const x = initial.value.trim() === '' ? 0 : parseNumber(initial.value), y = parseNumber(goal.value);
    return { x, y, xBad: x === null || x > LIMITS.hours, yBad: y === null || y <= 0 || y > LIMITS.hours };
  };
  const preview = () => {
    const { x, y, xBad, yBad } = read();
    app.tank.glide(xBad || yBad ? dry : { goal: y, initial: x, reports: [] }, { marks: !yBad });
    problem.hidden = true;
  };
  // The key at the corner of the keyboard leads to the next field, and from the last one it sends the form.
  const next = e => {
    const after = fields[fields.indexOf(e.target) + 1];
    if (e.key === 'Enter' && after) { e.preventDefault(); after.focus(); }
  };
  const naming = (id, look, hint) => {
    const input = h('input', { id, class: look, type: 'text', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'next', maxlength: LIMITS.counter, placeholder: hint, 'aria-required': 'true', dir: 'rtl',
      oninput: () => { dirDefault(input); problem.hidden = true; }, onkeydown: next });
    return input;
  };
  const number = (id, hint) => h('input', { id, class: 'gauge', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', maxlength: 7, placeholder: hint, oninput: preview, onkeydown: next, onfocus: e => e.target.select(), 'aria-describedby': 'academic-note' });
  const name = naming('counter-name', 'gauge gauge-name', NAME_HINT), initial = number('initial', '0'), goal = number('goal', '80'), older = nameless && naming('older-name', 'input', 'למשל: ספריית הקהילה');
  const fields = [name, initial, goal, older].filter(Boolean);
  const problem = h('p', { class: 'error', role: 'alert', hidden: true });

  function missing() {
    const { xBad, yBad } = read(), called = name.value.trim();
    if (!called) return [NAME_MISSING, name];
    if (store.taken(called)) return [NAME_TAKEN, name];
    if (xBad) return ['צריך מספר, למשל 12 או 7.5.', initial];
    if (yBad) return ['חסר יעד. צריך מספר גדול מאפס, למשל 80.', goal];
    if (older && !older.value.trim()) return ['חסר שם להתנדבות הקיימת.', older];
    return older && sameName(older.value, called) ? ['לשתי ההתנדבויות יש אותו שם. צריך שמות שונים.', older] : null;
  }

  const submit = e => {
    e.preventDefault();
    const bad = missing(), { x, y } = read();
    if (bad) return complain(problem, bad);
    if (older && !app.attempt(() => store.editCounter(nameless.id, { ...nameless, name: older.value }))) return;
    if (!app.attempt(() => store.addCounter({ name: name.value, initial: x, goal: y }))) return;
    keepData();
    app.guard = null;
    document.activeElement?.blur();
    // On iPhone, Safari may clear the data of sites that were not visited for a week, so this comes first.
    if (first && isIOS && canSuggestInstall()) app.go('install', { first: true }); else app.home();
  };

  const row = (input, label, unit) => h('div', { class: 'gauge-row' }, h('label', { for: input.id }, label), input, unit && h('span', {}, unit));
  const el = h('section', { class: `leaf task welcome${first ? '' : ' is-another'}${older ? ' has-older' : ''}` },
    first
      ? [h('h1', { class: 'title', tabindex: -1 }, 'בשעה טובה'), h('p', { class: 'lead' }, 'כל שעת התנדבות היא עוד מים באקווריום.')]
      : [h('header', { class: 'bar' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'חזרה', onclick: () => app.back() }, icon('back', 26)), h('h1', { tabindex: -1 }, 'התנדבות נוספת'), h('span', { class: 'icon-btn' })),
        h('p', { class: 'lead' }, 'לכל התנדבות אקווריום, יעד והיסטוריה משלה. עוברים ביניהן ליד הכותרת, בראש המסך.')],
    app.blocked && h('p', { class: 'error' }, 'הדפדפן חוסם שמירה, ולכן השעות יימחקו בסגירה. כדאי לצאת ממצב גלישה פרטית.'),
    h('div', { class: 'tank-slot' }, app.tank.el),
    h('form', { novalidate: true, onsubmit: submit },
      h('div', { class: 'gauges' }, row(name, 'שם ההתנדבות'), row(initial, 'כבר עשיתי', 'שעות אקדמיות'), row(goal, 'מתוך יעד של', 'שעות אקדמיות')),
      older && h('div', { class: 'field' }, h('label', { class: 'field-label', for: older.id }, 'ואיך לקרוא להתנדבות הקיימת?'), older),
      h('p', { class: 'note', id: 'academic-note' }, h('b', {}, 'שעה אקדמית אחת היא 45 דקות.'), first && ' הכול נשמר רק בטלפון הזה.'),
      h('div', { class: 'save-bar' }, h('button', { class: 'cta', type: 'submit' }, first ? 'להתחיל' : 'הוספת ההתנדבות')),
      first && h('button', { type: 'button', class: 'link', onclick: () => pickBackup(app) }, 'יש לי קובץ גיבוי')));

  return {
    el, board: 'home',
    shown() {
      app.tank.tank.dress('day'); app.tank.tank.resize(); app.tank.show(dry, { marks: false });
      if (!first) app.guard = () => fields.some(f => f.value.trim());
    },
    leave() { app.tank.tank.stop(); },
  };
}
