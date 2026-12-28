// The report as a file: a preview of what will be in it, a name, and two formats.
import { h, toast, dirDefault, dirOf } from './ui.js';
import { totals, num, academicPhrase, isoDay, slashDate } from './hours.js';
import { sortReports, LIMITS } from './store.js';
import { isAndroid } from './platform.js';
import { canShareFile, download, share, fileName } from './files.js';
import { tabBar } from './dropbar.js';

const FILES = [
  { ext: 'pdf', title: 'PDF', about: 'דוח מסודר להדפסה ולהגשה', type: 'application/pdf' },
  { ext: 'xlsx', title: 'Excel', about: 'טבלה עם נוסחאות וסינון', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
];

/** Oldest first, the way a log is read. Reports without a date close the list. */
export function reportOrder(reports) {
  const list = sortReports(reports).reverse();
  return [...list.filter(r => r.date), ...list.filter(r => !r.date)];
}

let fonts = null;
const loadFonts = () => (fonts ??= Promise.all(['regular', 'bold'].map(async w => {
  const r = await fetch(`fonts/heebo-${w}.ttf`);
  if (!r.ok) throw new Error('font');
  return r.arrayBuffer();
})).then(([regular, bold]) => ({ regular, bold })).catch(e => { fonts = null; throw e; }));

async function build(ext, state, name) {
  const list = reportOrder(state.reports), now = new Date();
  if (ext === 'xlsx') return (await import('./xlsx.js')).buildXlsx(state, list, { name, now });
  const [{ buildPdf }, faces] = await Promise.all([import('./pdf.js'), loadFonts()]);
  return buildPdf(state, list, { name, now, fonts: faces });
}

export function exportView(app) {
  const state = app.store.counter, { prefs } = app.store.state, t = totals(state), bar = tabBar(app, 'ייצוא');
  if (!state.reports.length && !state.initial) {
    return { el: h('section', { class: 'leaf nothing' }, bar, h('p', { class: 'lead' }, 'אחרי הדיווח הראשון אפשר להוציא מכאן דוח ב־PDF או ב־Excel.'),
      h('button', { type: 'button', class: 'cta', onclick: () => app.go('report') }, 'דיווח חדש')), board: 'export', tabs: true, live: true };
  }
  loadFonts().catch(() => {});                             // ready by the time a button is pressed

  const shownName = h('bdi', {}), nameLine = h('p', { class: 'paper-name' }, h('span', {}, 'שם: '), shownName);
  const showName = () => { shownName.textContent = name.value.trim(); shownName.dir = dirOf(name.value); nameLine.hidden = !shownName.textContent; dirDefault(name); };
  const name = h('input', { id: 'report-name', class: 'input', type: 'text', maxlength: LIMITS.name, autocomplete: 'name', enterkeyhint: 'done', value: prefs.name, placeholder: 'השם שיופיע בראש הדוח',
    oninput: showName, onkeydown: e => { if (e.key === 'Enter') name.blur(); }, onchange: () => keepName() });
  const keepName = () => { const v = name.value.trim(); if (v !== app.store.state.prefs.name) app.attempt(() => app.store.setPrefs({ name: v })); };
  showName();

  const list = reportOrder(state.reports), first = list.slice(0, 3), rest = list.length - first.length;
  const paper = h('div', { class: 'paper', 'aria-hidden': 'true' }, h('p', { class: 'paper-title' }, 'דוח שעות התנדבות'), nameLine,
    state.name && h('p', { class: 'paper-name' }, h('span', {}, 'התנדבות: '), h('bdi', { dir: dirOf(state.name) }, state.name)),
    h('p', { class: 'paper-sum' }, h('b', {}, num(t.done)), ` מתוך ${academicPhrase(t.goal)}`),
    first.length ? h('ul', { class: 'paper-rows' }, first.map(r => h('li', {}, h('span', {}, r.date ? slashDate(r.date) : 'ללא תאריך'), h('span', {}, r.subject || r.place || r.notes), h('b', {}, num(r.hours))))) : null,
    rest > 0 ? h('p', { class: 'paper-rest' }, rest === 1 ? 'ועוד דיווח אחד' : `ועוד ${num(rest)} דיווחים`) : null);

  const give = async (file, how, button) => {
    keepName();
    const label = button.textContent, called = `${fileName('שעות התנדבות', state.name, name.value, isoDay())}.${file.ext}`;
    button.disabled = true; button.textContent = 'רגע…';
    try {
      const bytes = await build(file.ext, app.store.find(state.id) ?? state, name.value.trim());
      if (how === 'share') await share(bytes, called, file.type);
      else { download(bytes, called, file.type); toast(`קובץ ה־${file.title} ירד למכשיר.`); }
    } catch { toast('הכנת הקובץ נכשלה. כדאי לבדוק את החיבור ולנסות שוב.', { ms: 7000 }); } finally { button.disabled = false; button.textContent = label; }
  };
  const files = h('div', { class: 'files' }, FILES.map(file => {
    const can = canShareFile(`x.${file.ext}`, file.type), ways = [...(can ? [['share', 'שיתוף']] : []), ...(!can || isAndroid ? [['download', 'הורדה']] : [])];
    return h('section', { class: 'file' }, h('div', {}, h('h2', {}, file.title), h('p', {}, file.about)),
      h('div', { class: 'file-ways' }, ways.map(([how, label]) => h('button', { type: 'button', class: 'btn btn-ink', 'aria-label': `${label} של קובץ ${file.title}`, onclick: e => give(file, how, e.currentTarget) }, label))));
  }));

  const el = h('section', { class: 'leaf export' }, bar, paper,
    h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'report-name' }, 'השם שלי ', h('small', {}, '(לא חובה)')), name), files,
    h('p', { class: 'note' }, 'הקובץ נוצר בטלפון, ונשלח רק למי שבוחרים.'));
  return { el, board: 'export', tabs: true };
}
