// How to put the app on the home screen, in the words of the phone that is being held.
import { h, icon, toast } from './ui.js';
import { isIOS, isInAppBrowser, isStandalone, hasPrompt, onPromptChange, promptInstall, packRecord, addressWith, cleanAddress } from './platform.js';

const key = text => h('b', { class: 'key' }, text);
const then = text => h('span', { class: 'then' }, text);
const withIcon = name => h('span', { class: 'key key-icon' }, icon(name, 22));
const both = (name, text) => h('b', { class: 'key key-both' }, text, icon(name, 20));

export function install(app, { first = false } = {}) {
  const inside = isInAppBrowser();
  let gone = false;
  const steps = inside
    ? isIOS
      ? [['לחיצה על ', withIcon('compass'), ' או על ', key('פתיחה ב־Safari')], ['ב־Safari יופיע ההסבר להמשך.']]
      : [['לחיצה על ', withIcon('more'), ' בראש המסך'], ['לחיצה על ', key('פתיחה ב־Chrome')]]
    : isIOS
      ? [['לחיצה על ', withIcon('share'), ' (בחלק מהטלפונים הוא בתוך ', withIcon('dots'), ')'], ['גלילה למטה ולחיצה על ', both('addHome', 'הוספה למסך הבית')], ['לחיצה על ', key('הוסף'), then('מעכשיו נכנסים מהסמל החדש, וכל השעות כבר שם.')]]
      : [['לחיצה על ', withIcon('more'), ' ליד שורת הכתובת'], ['לחיצה על ', key('התקנה ויצירת קיצור דרך'), ' או על ', key('הוספה למסך הבית')], ['לחיצה על ', key('התקנה'), then('השעות כבר שם.')]];

  const tidy = () => { if (location.hash) history.replaceState(history.state, '', cleanAddress()); };
  const leave = () => { gone = true; tidy(); if (app.route.depth > 0) app.back(); else app.home(); };
  const seen = () => { if (!app.store.state.prefs.installSeen) app.attempt(() => app.store.setPrefs({ installSeen: true })); };
  const later = h('button', { type: 'button', class: 'btn btn-wide', onclick: () => { seen(); leave(); } }, first ? 'אחר כך' : 'חזרה');
  const now = h('button', { type: 'button', class: 'cta', hidden: true, onclick: async () => { if (await promptInstall()) { seen(); leave(); } } }, 'הוספה למסך הבית');
  const manual = h('ol', { class: 'steps' }, steps.map((s, i) => h('li', {}, h('span', { class: 'step-no', 'aria-hidden': 'true' }, i + 1), h('p', {}, ...s))));
  const refresh = () => { now.hidden = !hasPrompt(); manual.hidden = hasPrompt(); };
  const copy = async () => {
    const link = location.origin + cleanAddress();
    try { await navigator.clipboard.writeText(link); toast('הקישור הועתק.'); } catch { toast(link, { ms: 12000 }); }
  };

  const el = h('section', { class: 'leaf task install' },
    h('header', { class: 'bar' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'חזרה', onclick: () => { seen(); leave(); } }, icon('back', 26)), h('span', { class: 'icon-btn' })),
    h('h1', { class: 'title', tabindex: -1 }, inside ? 'קודם פותחים בדפדפן' : 'מוסיפים למסך הבית'),
    h('p', { class: 'lead' }, inside ? 'העמוד נפתח בתוך אפליקציה אחרת, ושם השעות לא נשמרות לאורך זמן.'
      : isIOS ? 'ב־Safari השעות עלולות להימחק אחרי שבוע בלי כניסה. במסך הבית הן נשמרות.' : 'האפליקציה תיפתח בלחיצה אחת, גם בלי אינטרנט.'),
    now, manual,
    inside && h('button', { type: 'button', class: 'cta', onclick: copy }, 'העתקת הקישור'),
    !inside && isIOS && h('p', { class: 'note carry', hidden: true }, 'הכתובת של העמוד הזה כוללת את השעות, כדי שיעברו למסך הבית. לשליחה לחברים: ', h('button', { type: 'button', class: 'link', onclick: copy }, 'העתקת קישור בלי השעות'), '.'),
    h('div', { class: 'save-bar' }, later));

  // On iPhone the home-screen icon keeps the address it was made from, so the record waits in it.
  const carry = async () => {
    if (!isIOS || inside || isStandalone() || !app.store.state) return;
    const packed = await packRecord(app.store.state);
    if (gone) return;
    if (packed.length > 60000) { toast('יש הרבה דיווחים. כדאי לשמור קובץ גיבוי בהגדרות ולשחזר אותו באפליקציה.', { ms: 12000 }); return; }
    history.replaceState(app.route, '', addressWith(packed));
    el.querySelector('.carry').hidden = app.store.state.counters.every(c => !c.reports.length && !c.initial);
  };
  const stop = onPromptChange(refresh);
  refresh();
  return { el, board: 'install', shown: carry, leave() { gone = true; stop(); tidy(); } };
}
