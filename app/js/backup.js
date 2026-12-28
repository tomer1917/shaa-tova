// The backup file: everything that is saved, out of the phone and back in.
import { h, toast, confirmBox } from './ui.js';
import { totals, num, academicPhrase, reportCount, isoDay, slashDate } from './hours.js';
import { Store } from './store.js';
import { canShareFile, download, share, fileName } from './files.js';

const JSON_TYPE = 'application/json';

export async function saveBackup(app) {
  const name = `${fileName('גיבוי שעות התנדבות', isoDay())}.json`, bytes = new TextEncoder().encode(app.store.backup());
  if (canShareFile(name, JSON_TYPE)) await share(bytes, name, JSON_TYPE);
  else { download(bytes, name, JSON_TYPE); toast('קובץ הגיבוי ירד למכשיר.'); }
}

/** "2 דיווחים, 8 מתוך 60 שעות אקדמיות", or a line that covers several volunteerings. */
function contents({ counters }) {
  const reports = reportCount(counters.reduce((n, c) => n + c.reports.length, 0));
  if (counters.length > 1) return `${counters.length} התנדבויות עם ${reports}`;
  const t = totals(counters[0]);
  return `${reports}, ${num(t.done)} מתוך ${academicPhrase(t.goal)}`;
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
      const when = Date.parse(JSON.parse(raw).savedAt);
      const yes = await confirmBox({ title: 'להחליף את הנתונים?', text: `בגיבוי${when ? ` מ־${slashDate(isoDay(new Date(when)))}` : ''} יש ${contents(found)}. מה ששמור עכשיו בטלפון יוחלף.`, yes: 'להחליף', no: 'ביטול' });
      if (!yes) return;
    }
    if (!app.attempt(() => app.store.replace(found))) return;
    await app.home();
    toast('הגיבוי שוחזר.');
  });
  document.body.append(input);
  input.click();
}
