// Start-up and navigation. Every view is a function that returns { el, board, tabs, leave }.
import { Store, KEY } from './store.js';
import { h, toast, say, named, confirmBox } from './ui.js';
import { totals, num, academicPhrase } from './hours.js';
import { TankView } from './tankview.js';
import { isIOS, isStandalone, recordInAddress, unpackRecord, cleanAddress, keepData } from './platform.js';
import { welcome, another } from './welcome.js';
import { home } from './home.js';
import { report } from './report.js';
import { historyView } from './history.js';
import { exportView } from './export.js';
import { settings } from './settings.js';
import { install } from './install.js';

const VIEWS = { home, report, history: historyView, export: exportView, settings, another, install };
const TABS = [['home', 'ראשי', 'var(--yellow)', 'var(--ink)'], ['history', 'היסטוריה', 'var(--blue)', '#fff'], ['export', 'ייצוא', 'var(--teal)', '#fff']];
const isTab = name => TABS.some(([id]) => id === name);
const GONE = KEY + ':wiped';

const root = document.getElementById('app');
const theme = document.querySelector('meta[name="theme-color"]');

let storage = null;
try { storage = window.localStorage; storage.getItem(KEY); } catch { storage = null; }

class App {
  constructor() {
    this.store = new Store(storage ?? memoryStorage());
    this.tank = new TankView();
    this.route = { view: 'home', params: {}, depth: 0 };
    this.current = null;
    this.blocked = !storage;    // the browser refuses to keep anything
    this.guard = null;          // set by a form that has unsaved text
    this.lit = new Set();       // reports to keep lit until they have been seen
    this.store.onChange(() => { if (this.current?.live) this.render({ keepScroll: true }); });
  }

  async start() {
    await this.adoptRecord();
    history.scrollRestoration = 'manual';       // pages are drawn anew on the way back, so the place is kept here
    history.replaceState(this.route, '', cleanAddress());
    addEventListener('popstate', e => this.onPop(e));
    // The browser tab and the installed app share one record on Android, so follow changes made next door.
    addEventListener('storage', e => { if (e.key === KEY || e.key === null) { this.store.reload(); this.store.emit(); } });
    this.render();
    if (this.store.damaged) toast('לא הצלחנו לקרוא את הנתונים השמורים. עותק שלהם נשאר בטלפון.', { ms: 12000 });
    if (this.store.state) keepData();
  }

  /** On iPhone the first launch from the home screen finds the record in its own address. */
  async adoptRecord() {
    const packed = recordInAddress();
    if (!packed || !isStandalone() || this.store.state || !storage || storage.getItem(GONE)) return;
    const found = await unpackRecord(packed);
    if (!found) return;
    try {
      this.store.replace(found.state);
      if (Date.now() - found.at > 864e5) toast('הנתונים שוחזרו מהרגע שבו האפליקציה נוספה למסך הבית.', { ms: 9000 });
    } catch { /* start from the welcome screen */ }
  }

  // ---------- navigation ----------

  go(view, params = {}) {
    if (view === 'home') { this.home(); return; }
    document.querySelector('.toast:not(:has(button))')?.remove();        // an old message must not cover the next page
    const from = this.route, swap = isTab(from.view) && from.view !== 'home' && isTab(view);
    if (!swap) history.replaceState({ ...from, y: scrollY, row: params.id }, '');        // where the way back leads
    this.route = { view, params, depth: swap ? from.depth : from.depth + 1 };
    history[swap ? 'replaceState' : 'pushState'](this.route, '');
    this.render();
  }

  back() { if (this.route.depth > 0) history.back(); }

  /** Returns to the main screen and resolves once it is showing. */
  home() {
    if (this.route.depth === 0) { this.render(); return Promise.resolve(); }
    return new Promise(done => { this.arrived = done; history.go(-this.route.depth); });
  }

  async onPop(e) {
    const next = e.state?.view ? e.state : { view: 'home', params: {}, depth: 0 };
    if (this.guard?.()) {
      history.pushState(this.route, '');
      const leave = await confirmBox({ title: 'לצאת בלי לשמור?', text: 'הפרטים שמולאו כאן לא יישמרו.', yes: 'לצאת בלי לשמור', no: 'להישאר כאן' });
      if (!leave) return;
      this.guard = null;
      history.back();
      return;
    }
    this.route = { view: next.view, params: next.params, depth: next.depth };
    this.render(this.arrived ? {} : { place: next });
    this.arrived?.(); this.arrived = null;
  }

  /** Shows another volunteering, in every part of the app at once. */
  choose(id, { keys = false } = {}) {
    const { live } = this.current;
    this.switching = true;                      // the water travels to its new level instead of jumping there
    this.store.select(id);                      // live views draw themselves again
    if (!live) this.render({ keepScroll: true });
    this.switching = false;
    if (keys) document.querySelector('.drop-pick')?.focus({ preventScroll: true });
    const { counter } = this.store, t = totals(counter);
    say(`${named(counter.name)}: ${num(t.done)} מתוך ${academicPhrase(t.goal)}`);
  }

  // ---------- drawing ----------

  render({ keepScroll = false, place } = {}) {
    const scroll = scrollY;
    this.current?.leave?.();
    this.guard = null;
    const known = this.store.state !== null;
    const make = known ? VIEWS[this.route.view] ?? home : welcome;
    const view = make(this, this.route.params ?? {});
    this.current = view;
    document.documentElement.dataset.board = view.board ?? 'home';
    if (keepScroll) view.el.style.animation = 'none';
    root.className = view.tabs ? 'has-tabs' : '';
    root.replaceChildren(view.el, ...(view.tabs ? [this.nav()] : []));
    theme.content = getComputedStyle(document.documentElement).backgroundColor;
    view.shown?.();
    window.scrollTo(0, keepScroll ? scroll : place?.y ?? 0);
    const row = place?.row && [...view.el.querySelectorAll('.row')].find(e => e.dataset.id === place.row);
    row?.scrollIntoView({ block: 'nearest' });
    if (!keepScroll && this.painted) (row || view.el.querySelector('h1'))?.focus({ preventScroll: true });
    this.painted = true;
  }

  nav() {
    return h('nav', { class: 'tabs', 'aria-label': 'חלקי האפליקציה' }, TABS.map(([id, label, color, ink]) => h('button', {
      type: 'button', class: 'tab', style: { '--tab': color, '--tab-ink': ink }, 'aria-current': this.route.view === id ? 'page' : null, onclick: () => { if (this.route.view !== id) this.go(id); else scrollTo({ top: 0, behavior: 'smooth' }); },
    }, label)));
  }

  /** Saving can fail when the phone is out of space. Say so and keep what was typed. */
  attempt(fn) {
    try { return fn(); } catch { toast('השמירה נכשלה. כדאי לפנות מקום בטלפון ולנסות שוב.', { ms: 9000 }); return null; }
  }

  wipe() {
    this.store.wipe();
    try { storage?.setItem(GONE, '1'); } catch { /* nothing to protect */ }
  }
}

function memoryStorage() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } }; }

// On iPhone the icon must keep the current address, so the manifest is only linked elsewhere.
if (!isIOS) document.head.append(h('link', { rel: 'manifest', href: 'manifest.webmanifest' }));

const app = new App();
app.start();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const offer = worker => toast('יש גרסה חדשה של האפליקציה.', { action: 'רענון', ms: 20000, onAction: () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); worker.postMessage('activate'); } });
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
      });
    } catch { /* works online without it */ }
  });
}
