// A time of day in 24-hour form, typed as two short numbers. The phone's own picker is not used for this, because
// it follows the settings of the phone and shows AM and PM on many of them.
import { h } from './ui.js';
import { parseTime, typedHours, typedMinutes } from './hours.js';

let serial = 0;

/** `onInput` gets "16:30", or an empty text while the time is not complete. `onFull` runs once the last digit is in. */
export function timeField({ label, value, hint, onInput, onFull }) {
  const id = `time-${++serial}`, t = parseTime(value), [h0, m0] = t === null ? ['', ''] : [Math.floor(t / 60), t % 60].map(n => String(n).padStart(2, '0')), [h1, m1] = hint.split(':');
  let fresh = false;                                  // the first digit after a tap on a box replaces what was in it
  const enter = e => { fresh = true; e.target.select(); };
  const part = (name, start, shown, take, max) => h('input', {
    type: 'text', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: max === 60 && !onFull ? 'done' : 'next', value: start, placeholder: shown, 'aria-label': `${label}: ${name}`,
    onfocus: enter, onclick: enter,
    oninput: e => { if (fresh && e.data && e.target.value.length > e.data.length) e.target.value = e.data; fresh = false; take(); },
    onkeydown: e => keys(e, max),
  });
  const hours = part('שעות', h0, h1, () => {
    const v = typedHours(hours.value);
    hours.value = v.hours;
    if (v.rest === null) { tell(); return; }
    minutes.focus();
    if (v.rest) { minutes.value = v.rest; takeMinutes(); } else tell();
  }, 24);
  const takeMinutes = () => {
    const v = typedMinutes(minutes.value);
    minutes.value = v.minutes;
    tell();
    if (v.full) onFull?.();
  };
  const minutes = part('דקות', m0, m1, takeMinutes, 60);

  const read = () => (hours.value.length === 2 && minutes.value.length === 2 ? `${hours.value}:${minutes.value}` : '');
  let told = read();
  const tell = () => { if (read() !== told) { told = read(); onInput(told); } };

  function keys(e, max) {
    const input = e.target, step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (step) {
      e.preventDefault();
      input.value = String(input.value ? (Number(input.value) + step + max) % max : Number(input.placeholder)).padStart(2, '0');
      input.select(); tell();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (input === hours) { minutes.focus(); return; }
      settle(); onFull?.();
      if (document.activeElement === input) input.blur();
    } else if (e.key === 'Backspace' && input === minutes && !input.value) { e.preventDefault(); hours.focus(); }
  }

  /** Finishes a time that was left half typed: 9 is 09, and 16 alone is 16:00. */
  const settle = () => {
    for (const p of [hours, minutes]) if (p.value.length === 1) p.value = `0${p.value}`;
    if (hours.value && !minutes.value) minutes.value = '00';
    tell();
  };

  hours.id = id;
  const box = h('div', { class: 'input time', dir: 'ltr', onfocusout: e => { if (!box.contains(e.relatedTarget)) settle(); } }, hours, h('span', { 'aria-hidden': 'true' }, ':'), minutes);
  return { input: hours, settle, el: h('div', { role: 'group', 'aria-label': label }, h('label', { class: 'field-label', for: id }, label), box) };
}
