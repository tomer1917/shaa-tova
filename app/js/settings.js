// Goal, backup, install, privacy and the way out.
import { h, icon, toast, confirmBox } from './ui.js';
import { totals, num, academicPhrase, parseNumber, isoDay, slashDate } from './hours.js';
import { LIMITS, Store } from './store.js';
import { canSuggestInstall, isIOS } from './platform.js';
import { canShareFile, download, share, fileName } from './files.js';

const JSON_TYPE = 'application/json';
const reportCount = n => (n === 1 ? 'דיווח אחד' : `${num(n)} דיווחים`);

export function settings(app) {
  const { state } = app.store;
  const number = (id, value) => h('input', { id, class: 'input input-number', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', maxlength: 7, value: num(value).replace(/,/g, ''), oninput: check, onfocus: e => e.target.select() });
  const goal = number('set-goal', state.goal), initial = number('set-initial', state.initial);
  const problem = h('p', { class: 'error', role: 'alert', hidden: true }), save = h('button', { type: 'submit', class: 'btn btn-ink btn-wide', disabled: true }, 'שמירה');
  const read = () => ({ goal: parseNumber(goal.value), initial: initial.value.trim() === '' ? 0 : parseNumber(initial.value) });
  function check() {
    const v = read();
    problem.hidden = true;
    save.disabled = v.goal === state.goal && v.initial === state.initial;
  }
  const submit = e => {
    e.preventDefault();
    const v = read(), badGoal = !v.goal || v.goal > LIMITS.hours, badInitial = v.initial === null || v.initial > LIMITS.hours;
    if (badGoal || badInitial) {
      problem.textContent = badGoal ? 'היעד צריך להיות מספר גדול מאפס, למשל 80.' : 'צריך מספר, למשל 12 או 7.5.';
      problem.hidden = false;
      (badGoal ? goal : initial).focus();
      return;
    }
    document.activeElement?.blur();
    if (!app.attempt(() => app.store.setGoal(v))) return;
    const t = totals(app.store.state);
    toast(`נשמר: ${num(t.done)} מתוך ${academicPhrase(t.goal)}.`);
  };

  const wipe = async () => {
    const yes = await confirmBox({ title: 'למחוק את כל הנתונים?', text: `${state.reports.length ? `${reportCount(state.reports.length)}, ` : ''}היעד והשעות הקודמות יימחקו מהטלפון. בלי קובץ גיבוי אי אפשר לשחזר אותם.`, yes: 'למחוק הכול', no: 'ביטול', danger: true });
    if (!yes) return;
    app.guard = null;
    app.wipe();
    await app.home();
    toast('כל הנתונים נמחקו.');
  };

  const el = h('section', { class: 'leaf task settings' },
    h('header', { class: 'bar' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'חזרה', onclick: () => app.back() }, icon('back', 26)), h('h1', { tabindex: -1 }, 'הגדרות'), h('span', { class: 'icon-btn' })),
    h('form', { novalidate: true, onsubmit: submit },
      h('section', { class: 'part' }, h('h2', { class: 'part-title' }, 'היעד'),
        h('div', { class: 'line' }, h('label', { for: 'set-goal' }, 'יעד בשעות אקדמיות'), goal),
        h('div', { class: 'line' }, h('label', { for: 'set-initial' }, 'שעות אקדמיות שנעשו לפני האפליקציה'), initial),
        problem, save)),
    h('section', { class: 'part' }, h('h2', { class: 'part-title' }, 'גיבוי'),
      h('p', {}, 'קובץ גיבוי מעביר את כל הדיווחים לטלפון אחר, או מחזיר אותם אחרי מחיקה.'),
      h('div', { class: 'pair acts' }, h('button', { type: 'button', class: 'btn', onclick: () => saveBackup(app) }, 'שמירת גיבוי'), h('button', { type: 'button', class: 'btn', onclick: () => pickBackup(app) }, 'שחזור מגיבוי'))),
    canSuggestInstall() && h('section', { class: 'part' }, h('h2', { class: 'part-title' }, 'הוספה למסך הבית'),
      h('p', {}, isIOS ? 'ב־Safari השעות עלולות להימחק אחרי שבוע בלי כניסה. במסך הבית הן נשמרות.' : 'כך האפליקציה נפתחת בלחיצה אחת, גם בלי אינטרנט.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn btn-wide', onclick: () => app.go('install') }, 'איך מוסיפים?'))),
    h('section', { class: 'part' }, h('h2', { class: 'part-title' }, 'פרטיות'),
      h('p', {}, 'הדיווחים נשמרים רק בטלפון הזה. אין חשבון ואין שרת, ואף אחד אחר לא רואה אותם.'),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn btn-wide', onclick: wipe }, icon('trash', 22), 'מחיקת כל הנתונים'))));
  return { el, board: 'settings', live: true, shown() { app.guard = null; } };
}

async function saveBackup(app) {
  const name = `${fileName('גיבוי שעות התנדבות', isoDay())}.json`, bytes = new TextEncoder().encode(app.store.backup());
  if (canShareFile(name, JSON_TYPE)) await share(bytes, name, JSON_TYPE);
  else { download(bytes, name, JSON_TYPE); toast('קובץ הגיבוי ירד למכשיר.'); }
}

/** Lets the person choose a backup file, shows what is in it, and only then replaces anything. */
export function pickBackup(app) {
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    let raw = '';
    try { raw = file.size < 2e7 ? await file.text() : ''; } catch { /* unreadable */ }
    const found = Store.readBackup(raw);
    if (!found) { toast('זה לא קובץ גיבוי של ״בשעה טובה״.', { ms: 6000 }); return; }
    if (app.store.state) {
      const t = totals(found), when = Date.parse(JSON.parse(raw).savedAt);
      const yes = await confirmBox({ title: 'להחליף את הנתונים?', text: `בגיבוי${when ? ` מ־${slashDate(isoDay(new Date(when)))}` : ''} יש ${reportCount(found.reports.length)}, ${num(t.done)} מתוך ${academicPhrase(t.goal)}. מה ששמור עכשיו בטלפון יוחלף.`, yes: 'להחליף', no: 'ביטול' });
      if (!yes) return;
    }
    if (!app.attempt(() => app.store.replace(found))) return;
    await app.home();
    toast('הגיבוי שוחזר.');
  });
  document.body.append(input);
  input.click();
}
