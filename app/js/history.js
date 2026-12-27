// Every report by month, with subtotals that add up to the count on the main screen.
import { h } from './ui.js';
import { totals, num, academicPhrase, monthName, toAcademic, toMinutes } from './hours.js';
import { sortReports } from './store.js';
import { fishByReport, reportRow } from './home.js';

const sum = list => toAcademic(list.reduce((s, r) => s + toMinutes(r.hours), 0));
const reportCount = n => (n === 1 ? 'דיווח אחד' : `${num(n)} דיווחים`);

export function historyView(app) {
  const { state } = app.store, t = totals(state), species = fishByReport(state), months = new Map(), undated = [];
  for (const r of sortReports(state.reports)) {
    if (!r.date) { undated.push(r); continue; }
    const key = r.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), r]);
  }
  const group = (title, list) => h('section', { class: 'month' },
    h('h2', {}, h('span', {}, title), h('span', { class: 'month-sum' }, num(sum(list)), h('span', { class: 'sr' }, ' שעות אקדמיות'))),
    h('ul', {}, list.map(r => reportRow(app, r, species.get(r.id), { full: true }))));

  const empty = !state.reports.length;
  const el = h('section', { class: 'leaf history' },
    h('header', { class: 'bar' }, h('h1', { tabindex: -1 }, 'היסטוריה')),
    empty
      ? h('div', { class: 'nothing' }, h('p', { class: 'lead' }, 'כאן יופיעו כל הדיווחים, לפי חודשים. לחיצה על דיווח תפתח אותו לעריכה.'),
        h('button', { type: 'button', class: 'cta', onclick: () => app.go('report') }, 'דיווח חדש'))
      : [h('p', { class: 'summary' }, h('b', {}, reportCount(state.reports.length)), `, ${academicPhrase(t.reported)}`),
        h('p', { class: 'note' }, 'לחיצה על דיווח פותחת אותו לעריכה.'),
        [...months].map(([key, list]) => group(monthName(`${key}-01`), list)), undated.length ? group('בלי תאריך', undated) : null],
    // Hours from before the app are part of the count, so they are part of the list.
    state.initial > 0 && h('section', { class: 'month' }, h('h2', {}, h('span', {}, 'לפני האפליקציה'), h('span', { class: 'month-sum' }, num(state.initial), h('span', { class: 'sr' }, ' שעות אקדמיות'))),
      h('button', { type: 'button', class: 'link', onclick: () => app.go('settings') }, 'עדכון המספר הזה')),
    h('p', { class: 'grand' }, h('span', {}, 'סך הכול'), h('b', {}, num(t.done)), h('small', {}, `מתוך ${academicPhrase(t.goal)}`)));
  return { el, board: 'history', tabs: true, live: true, leave() { app.watchers = []; } };
}
