// The drop bar beside a title: which volunteering is on show. It is there only when there is more than one.
import { h, icon, dirOf, named } from './ui.js';
import { totals, num } from './hours.js';

/** The look is drawn, and the list is the phone's own, so it opens the way every list on that phone does. */
export function dropBar(app, { wide = false } = {}) {
  const { counters, active } = app.store.state;
  if (counters.length < 2) return null;
  let keys = false;                                   // someone on a keyboard goes on from the same place
  const pick = h('select', { class: 'drop-pick', 'aria-label': 'ההתנדבות שמוצגת', onkeydown: () => { keys = true; }, onpointerdown: () => { keys = false; }, onchange: () => app.choose(pick.value, { keys }) },
    counters.map(c => h('option', { value: c.id }, `${named(c.name)} · ${num(totals(c).done)} מתוך ${num(c.goal)}`)));
  pick.value = active;
  // Every name takes part in the width, so the bar does not jump when the choice changes.
  return h('span', { class: wide ? 'drop drop-wide' : 'drop' }, pick, h('span', { class: 'drop-face', 'aria-hidden': 'true' },
    h('span', { class: 'drop-names' }, counters.map(c => h('span', { class: c.id === active ? null : 'is-other', dir: dirOf(c.name) }, c.name))), icon('down', 20)));
}

/** The top of a tab: its title, the drop bar, and whatever belongs at the far end. */
export function tabBar(app, title, end) {
  const drop = dropBar(app), name = h('div', { class: 'bar-name' }, h('h1', { tabindex: -1 }, title), drop), bar = h('header', { class: drop ? 'bar has-drop' : 'bar' }, name, end);
  // A long name takes a line of its own, and on a short screen the aquarium makes room for it.
  if (drop) new ResizeObserver(() => bar.classList.toggle('is-two', name.offsetHeight > 60)).observe(name);
  return bar;
}
