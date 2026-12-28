// The volunteering on show and its goal, another volunteering, backup, install, privacy and the way out.
import { h, icon, toast, confirmBox, dirDefault, complain, named } from './ui.js';
import { totals, num, academicPhrase, reportCount, parseNumber } from './hours.js';
import { LIMITS } from './store.js';
import { canSuggestInstall, isIOS } from './platform.js';
import { NAME_HINT, NAME_MISSING, NAME_TAKEN } from './welcome.js';
import { dropBar } from './dropbar.js';
import { saveBackup, pickBackup } from './backup.js';

export function settings(app) {
  const { store } = app, { counter } = store, { counters } = store.state, several = counters.length > 1;

  // ---------- the volunteering on show ----------
  const number = (id, value) => h('input', { id, class: 'input input-number', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', maxlength: 7, value: num(value).replace(/,/g, ''), oninput: check, onfocus: e => e.target.select() });
  const name = h('input', { id: 'set-name', class: 'input', type: 'text', autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'done', maxlength: LIMITS.counter, value: counter.name, placeholder: NAME_HINT, 'aria-required': 'true', oninput: () => { dirDefault(name); check(); } });
  const goal = number('set-goal', counter.goal), initial = number('set-initial', counter.initial);
  const problem = h('p', { class: 'error', role: 'alert', hidden: true }), save = h('button', { type: 'submit', class: 'btn btn-ink btn-wide', disabled: true }, 'שמירה');
  const read = () => ({ name: name.value.trim(), goal: parseNumber(goal.value), initial: initial.value.trim() === '' ? 0 : parseNumber(initial.value) });
  dirDefault(name);
  function check() {
    const v = read();
    problem.hidden = true;
    save.disabled = v.name === counter.name && v.goal === counter.goal && v.initial === counter.initial;
  }
  function wrong(v) {
    if (!v.name) return [NAME_MISSING, name];
    if (store.taken(v.name, counter.id)) return [NAME_TAKEN, name];
    if (!v.goal || v.goal > LIMITS.hours) return ['היעד צריך להיות מספר גדול מאפס, למשל 80.', goal];
    return v.initial === null || v.initial > LIMITS.hours ? ['צריך מספר, למשל 12 או 7.5.', initial] : null;
  }
  const submit = e => {
    e.preventDefault();
    const v = read(), bad = wrong(v);
    if (bad) return complain(problem, bad);
    document.activeElement?.blur();
    if (!app.attempt(() => store.editCounter(counter.id, v))) return;
    const t = totals(store.counter);
    toast(`נשמר: ${num(t.done)} מתוך ${academicPhrase(t.goal)}.`);
  };
  const remove = async () => {
    const yes = await confirmBox({ title: 'למחוק את ההתנדבות?', text: `${named(counter.name)}: ${counter.reports.length ? `${reportCount(counter.reports.length)}, ` : ''}היעד והשעות הקודמות יימחקו מהטלפון.`, yes: 'למחוק', no: 'ביטול', danger: true });
    const gone = yes && app.attempt(() => store.removeCounter(counter.id));
    if (gone) toast('ההתנדבות נמחקה.', { action: 'ביטול', onAction: () => app.attempt(() => store.restoreCounter(gone)) });
  };

  // ---------- everything ----------
  const wipe = async () => {
    const reports = counters.reduce((n, c) => n + c.reports.length, 0), count = reports ? reportCount(reports) : '';
    const text = several ? `כל ההתנדבויות${count && `, עם ${count},`} יימחקו מהטלפון. בלי קובץ גיבוי אי אפשר לשחזר אותן.`
      : `${count && `${count}, `}היעד והשעות הקודמות יימחקו מהטלפון. בלי קובץ גיבוי אי אפשר לשחזר אותם.`;
    if (!await confirmBox({ title: 'למחוק את כל הנתונים?', text, yes: 'למחוק הכול', no: 'ביטול', danger: true })) return;
    app.guard = null;
    app.wipe();
    await app.home();
    toast('כל הנתונים נמחקו.');
  };

  const part = (title, ...content) => h('section', { class: 'part' }, h('h2', { class: 'part-title' }, title), ...content);
  const full = counters.length >= LIMITS.counters;
  const el = h('section', { class: 'leaf task settings' },
    h('header', { class: 'bar' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'חזרה', onclick: () => app.back() }, icon('back', 26)), h('h1', { tabindex: -1 }, 'הגדרות'), h('span', { class: 'icon-btn' })),
    h('form', { novalidate: true, onsubmit: submit }, part('ההתנדבות', dropBar(app, { wide: true }),
      h('div', { class: 'line line-name' }, h('label', { for: 'set-name' }, 'שם'), name),
      h('div', { class: 'line' }, h('label', { for: 'set-goal' }, 'יעד בשעות אקדמיות'), goal),
      h('div', { class: 'line' }, h('label', { for: 'set-initial' }, 'שעות אקדמיות שנעשו לפני האפליקציה'), initial),
      save,
      several && h('button', { type: 'button', class: 'btn btn-wide', onclick: remove }, icon('trash', 22), 'מחיקת ההתנדבות'))),
    part('התנדבות נוספת', h('p', {}, full ? `אפשר לשמור עד ${LIMITS.counters} התנדבויות.` : 'לכל התנדבות אקווריום, יעד והיסטוריה משלה.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn btn-wide', disabled: full, onclick: () => app.go('another') }, icon('plus', 22), 'הוספת התנדבות'))),
    part('גיבוי', h('p', {}, 'קובץ גיבוי מעביר הכול לטלפון אחר, או מחזיר הכול אחרי מחיקה.'),
      h('div', { class: 'pair acts' }, h('button', { type: 'button', class: 'btn', onclick: () => saveBackup(app) }, 'שמירת גיבוי'), h('button', { type: 'button', class: 'btn', onclick: () => pickBackup(app) }, 'שחזור מגיבוי'))),
    canSuggestInstall() && part('הוספה למסך הבית', h('p', {}, isIOS ? 'ב־Safari השעות עלולות להימחק אחרי שבוע בלי כניסה. במסך הבית הן נשמרות.' : 'כך האפליקציה נפתחת בלחיצה אחת, גם בלי אינטרנט.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn btn-wide', onclick: () => app.go('install') }, 'איך מוסיפים?'))),
    part('פרטיות', h('p', {}, 'הדיווחים נשמרים רק בטלפון הזה. אין חשבון ואין שרת, ואף אחד אחר לא רואה אותם.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn btn-wide', onclick: wipe }, icon('trash', 22), 'מחיקת כל הנתונים'))));
  return { el, board: 'settings', live: true, shown() { app.guard = null; } };
}
