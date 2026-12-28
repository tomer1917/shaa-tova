// Main screen: the count, the aquarium, one button, the latest reports.
import { h, icon, ltr } from './ui.js';
import { totals, num, academicPhrase, durationPhrase, longDate } from './hours.js';
import { sortReports } from './store.js';
import { levelMarks, levelOf, population, fishSvg } from './fish.js';
import { canSuggestInstall, isInAppBrowser, isIOS } from './platform.js';
import { tabBar } from './dropbar.js';

/** Rough width of a number in ems of the heavy face, so any count fits the row. */
const ems = text => [...text].reduce((w, c) => w + (/\d/.test(c) ? 0.55 : 0.26), 0);

export function bigCount(text) { return h('strong', { class: 'big', style: { '--em': ems(text).toFixed(2) } }, ltr(text)); }

export function leftLine(t) {
  if (t.over > 0) return `היעד הושלם, ועוד ${academicPhrase(t.over)} מעבר לו`;
  if (t.reached) return 'היעד הושלם. בשעה טובה!';
  return num(t.left) === '1' ? 'נשארה עוד שעה אקדמית אחת' : `נשארו עוד ${academicPhrase(t.left)}`;
}

function nextFishLine(t, state) {
  if (t.reached) return null;
  const marks = levelMarks(state.goal), gap = marks[levelOf(t.done, marks)] - t.done;
  return num(gap) === '1' ? 'עוד שעה אחת לדג הבא' : `עוד ${num(gap)} שעות לדג הבא`;
}

/** The fish that came in with each report, by report id. */
export const fishByReport = state => new Map(population(state).fish.map(f => [f.key, f.species]));

export function reportRow(app, r, species, { full = false } = {}) {
  const when = !full ? null : r.mode === 'window' ? ltr(`${r.start}–${r.end}`) : r.mode === 'regular' ? `${durationPhrase(r.minutes)} על השעון` : null;
  const more = [when, r.subject, r.place, r.notes].filter(Boolean);
  const lit = app.lit.has(r.id);
  const row = h('button', { type: 'button', class: lit ? 'row is-lit' : 'row', 'data-id': r.id, onclick: () => app.go('report', { id: r.id }) },
    fishSvg(species ?? 0, 30),
    h('span', {}, h('span', { class: 'row-date' }, longDate(r.date)),
      more.length ? h('span', { class: 'row-more' }, more.flatMap((m, i) => (i ? ['\u00a0· ', m] : [m]))) : null),
    h('span', { class: 'row-hours' }, h('span', { 'aria-hidden': 'true' }, num(r.hours)), h('span', { class: 'sr' }, `${academicPhrase(r.hours)}, לעריכה`)));
  if (lit) watchSeen(app, row, r.id);
  return h('li', {}, row);
}

function watchSeen(app, row, id) {
  const eye = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || document.querySelector('.pour')) return;
    eye.disconnect();
    setTimeout(() => {
      if (!row.isConnected) return;                   // left before it was read, so the next row for this report stays lit
      app.lit.delete(id); row.classList.add('is-seen'); row.classList.remove('is-lit');
    }, 2600);
  }, { threshold: 0.6 });
  eye.observe(row);
  app.watchers = [...(app.watchers ?? []), () => { eye.unobserve(row); eye.observe(row); }];
}

export function home(app, { holdBack } = {}) {
  const state = app.store.counter, hold = app.holdBack ?? holdBack ?? null;
  const shown = hold ? { ...state, reports: state.reports.filter(r => r.id !== hold) } : state;
  const t = totals(shown), latest = sortReports(state.reports).slice(0, 3), species = fishByReport(state), next = nextFishLine(t, state);
  // The newest entries belong on the main screen even when their date is older.
  for (const id of app.lit) { const r = state.reports.find(x => x.id === id); if (r && !latest.includes(r)) latest.splice(2, 1, r); }

  const slot = h('div', { class: 'tank-slot' }, app.tank.el);
  const el = h('section', { class: 'leaf' },
    tabBar(app, 'בשעה טובה', h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'הגדרות', onclick: () => app.go('settings') }, icon('settings', 26))),
    h('div', { class: 'count' }, h('div', { class: 'count-row' }, bigCount(num(t.done)),
      h('p', { class: 'count-of' }, 'מתוך ', num(state.goal), h('br'), 'שעות אקדמיות'))),
    slot,
    h('p', { class: 'left-line' }, leftLine(t)), next && h('p', { class: 'next-line' }, next),
    h('button', { type: 'button', class: 'cta', onclick: () => app.go('report') }, 'דיווח חדש'),
    installBanner(app),
    h('section', { class: 'recent' },
      h('div', { class: 'recent-head' }, h('h2', {}, 'הדיווחים האחרונים'),
        state.reports.length > 3 && h('button', { type: 'button', class: 'link', onclick: () => app.go('history') }, 'לכל הדיווחים')),
      latest.length ? h('ul', {}, latest.map(r => reportRow(app, r, species.get(r.id))))
        : h('p', { class: 'empty' }, 'עוד אין דיווחים. הדיווח הראשון ימזוג לאקווריום כוס מים, ואיתה דג.')));

  const { switching } = app;
  return { el, board: 'home', tabs: true, live: true, slot, shown() { app.tank.tank.dress('day'); app.tank.tank.resize(); if (switching) { app.tank.glide(state); app.tank.tank.start(); } else app.tank.show(state, { holdBack: hold }); }, leave() { app.tank.tank.stop(); app.watchers = []; } };
}

function installBanner(app) {
  const inside = isInAppBrowser(), seen = app.store.state.prefs.installSeen;
  if (!canSuggestInstall() || (seen && !isIOS && !inside)) return null;
  // On iPhone the home-screen app and Safari keep separate records, so a visit through the old link gets a hint.
  return h('div', { class: 'banner' }, h('span', { class: 'icon-btn' }, icon(inside ? 'compass' : 'addHome', 28)),
    h('p', {}, inside ? 'כדי שהשעות יישמרו, צריך לפתוח בדפדפן' : !isIOS ? 'אפשר להוסיף את האפליקציה למסך הבית'
      : seen ? 'כבר במסך הבית? כדאי לדווח משם. כאן נשמר עותק נפרד' : 'כדי שהשעות לא יימחקו, כדאי להוסיף למסך הבית'),
    h('button', { type: 'button', onclick: () => app.go('install') }, 'איך?'));
}
