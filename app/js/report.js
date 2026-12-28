// Reporting a session: for which volunteering, when, how long, how to round, and a few optional details.
import { h, icon, toast, dirDefault, named } from './ui.js';
import { evaluate, roundingOptions, totals, num, academicPhrase, durationPhrase, longDate, isoDay, shiftDay, parseNumber, crossesMidnight, parseTime, toMinutes, windowMinutes } from './hours.js';
import { recentValues, LIMITS } from './store.js';
import { timeField } from './timefield.js';
import { pour } from './pour.js';

let serial = 0;
const uid = name => `${name}-${++serial}`;

const MODES = [['academic', 'שעות אקדמיות'], ['regular', 'שעות רגילות'], ['window', 'משעה עד שעה']];
const ROUNDS = [['none', 'בלי לעגל', 'exact'], ['up', 'למעלה', 'up'], ['down', 'למטה', 'down']];

function blank(prefs) {
  return { when: 'today', date: '', mode: prefs.mode, academic: '1', hours: '1', minutes: '0', start: '', end: '', rounding: prefs.rounding, place: '', subject: '', notes: '' };
}

function fromReport(r) {
  const today = isoDay(), total = r.minutes ?? toMinutes(r.hours);
  return {
    when: r.date === null ? 'none' : r.date === today ? 'today' : r.date === shiftDay(today, -1) ? 'yesterday' : 'other', date: r.date ?? '',
    mode: r.mode, academic: r.mode === 'academic' ? num(r.hours) : '1',
    hours: String(Math.floor(total / 60)), minutes: String(Math.round((total % 60) * 100) / 100), start: r.start ?? '', end: r.end ?? '',
    rounding: r.rounding, place: r.place, subject: r.subject, notes: r.notes,
  };
}

export function report(app, { id } = {}) {
  const { store } = app, origin = id ? store.holder(id) : store.counter, old = id ? origin?.reports.find(r => r.id === id) : null;
  if (id && !old) { queueMicrotask(() => app.back()); return { el: h('section', { class: 'leaf' }), board: 'report' }; }
  const form = old ? fromReport(old) : blank(store.state.prefs), first = { ...form };
  let tried = false;

  // ---------- which volunteering ----------
  // The report keeps to the one chosen here, whatever is on show elsewhere by the time it is saved.
  let chosen = origin.id;
  const into = () => store.find(chosen) ?? store.counter, others = () => into().reports.filter(r => r.id !== old?.id);
  const whichName = uid('which'), { counters } = store.state;
  const which = counters.length > 1 && h('fieldset', { class: 'part' }, h('legend', {}, 'לאיזו התנדבות?'),
    h('div', { class: 'chips' }, counters.map(c => radio(whichName, c.id, c.id === chosen, 'chip', () => { chosen = c.id; suggestions.forEach(fill => fill()); refresh(); }, c.name))));

  // ---------- when ----------
  const dateInput = h('input', { class: 'input', type: 'date', value: form.date, 'aria-label': 'תאריך', oninput: () => { form.date = dateInput.value; refresh(); } });
  const datePicker = h('div', { class: 'picker when', 'data-hint': 'בחירת תאריך' }, dateInput);
  const dateNote = h('p', { class: 'note', 'aria-live': 'polite' });
  const chosenDate = () => ({ today: isoDay(), yesterday: shiftDay(isoDay(), -1), none: null, other: form.date || undefined })[form.when];
  const whenName = uid('when');
  const when = h('fieldset', { class: 'part' }, h('legend', {}, 'מתי?'),
    h('div', { class: 'chips' }, [['today', 'היום'], ['yesterday', 'אתמול'], ['other', 'תאריך אחר'], ['none', 'בלי תאריך']].map(([value, label]) => radio(whenName, value, form.when === value, 'chip', () => {
      form.when = value; refresh();
      if (value === 'other' && !form.date) { dateInput.focus(); try { dateInput.showPicker(); } catch { /* the field itself opens the picker */ } }
    }, label))), datePicker, dateNote);

  // ---------- how long ----------
  const academic = stepper({ label: 'מספר השעות האקדמיות', value: form.academic, step: 1, onInput: v => { form.academic = v; refresh(); } });
  const hours = stepper({ label: 'שעות', value: form.hours, step: 1, onInput: v => { form.hours = v; refresh(); } });
  const minutes = stepper({ label: 'דקות', value: form.minutes, step: 15, onInput: v => { form.minutes = v; refresh(); }, carry: dir => {
    // Past 45 minutes the hours move, and stepping down from zero borrows from them.
    const m = parseNumber(form.minutes) ?? 0, hr = parseNumber(form.hours) ?? 0;
    if (dir > 0 && m >= 45) { hours.set(String(Math.floor(hr) + 1)); return '0'; }
    if (dir < 0 && m <= 0 && hr >= 1) { hours.set(String(Math.ceil(hr) - 1)); return '45'; }
    return null;
  } });
  const start = timeField({ label: 'משעה', value: form.start, hint: '16:00', onInput: v => { form.start = v; refresh(); }, onFull: () => { if (!form.end) end.input.focus(); } });
  const end = timeField({ label: 'עד שעה', value: form.end, hint: '17:30', onInput: v => { form.end = v; refresh(); } });
  const result = h('p', { class: 'note', 'aria-live': 'polite' });
  const panels = {
    academic: h('div', { class: 'panel' }, academic.el, h('p', { class: 'stepper-unit' }, 'שעות אקדמיות')),
    regular: h('div', { class: 'panel' }, h('div', { class: 'stepper-row' }, h('p', { class: 'stepper-unit' }, 'שעות'), hours.el), h('div', { class: 'stepper-row' }, h('p', { class: 'stepper-unit' }, 'דקות'), minutes.el)),
    window: h('div', { class: 'panel' }, h('div', { class: 'pair' }, start.el, end.el)),
  };
  const modeName = uid('mode');
  const amount = h('fieldset', { class: 'part' }, h('legend', {}, 'כמה זמן?'),
    h('div', { class: 'modes' }, MODES.map(([value, label]) => radio(modeName, value, form.mode === value, 'mode', () => { form.mode = value; tried = false; refresh(); }, label))),
    Object.values(panels), result);

  // ---------- rounding ----------
  const roundName = uid('round');
  const rounds = ROUNDS.map(([value, label, key]) => {
    const b = h('b', {}, '');
    return { value, key, b, el: radio(roundName, value, form.rounding === value, 'round', () => { form.rounding = value; refresh(); }, b, h('span', {}, label)) };
  });
  const rounding = h('fieldset', { class: 'part' }, h('legend', {}, 'איך לעגל?'), h('div', { class: 'rounds' }, rounds.map(r => r.el)));

  // ---------- details ----------
  const suggestions = [];
  const details = h('fieldset', { class: 'part' }, h('legend', {}, 'פרטים על המפגש ', h('small', {}, '(לא חובה)')),
    textField({ label: 'מקום', key: 'place', hint: 'למשל: ספריית הקהילה' }), textField({ label: 'הנושא שנלמד', key: 'subject', hint: 'למשל: שברים' }),
    textField({ label: 'הערות', key: 'notes', hint: 'כל מה שכדאי לזכור', long: true }));

  function textField({ label, key, hint, long }) {
    const fieldId = uid(key);
    const input = h(long ? 'textarea' : 'input', { id: fieldId, class: 'input', type: long ? null : 'text', maxlength: LIMITS[key], placeholder: hint, autocomplete: 'off', autocapitalize: 'off', enterkeyhint: long ? null : 'done', value: form[key], dir: 'auto',
      oninput: () => { form[key] = input.value; dirDefault(input); }, onkeydown: e => { if (!long && e.key === 'Enter') { e.preventDefault(); input.blur(); } } });
    dirDefault(input);
    const recent = h('div', { class: 'field-chips', role: 'group', 'aria-label': `${label}: מדיווחים קודמים` });
    const fill = () => {
      const values = recentValues(others(), key).filter(v => v !== form[key]);
      recent.hidden = !values.length;
      recent.replaceChildren(...values.map(v => h('button', { type: 'button', class: 'chip chip-small', onclick: () => { input.value = form[key] = v; dirDefault(input); } }, v)));
    };
    if (!long) { suggestions.push(fill); fill(); }
    return h('div', { class: 'field' }, h('label', { class: 'field-label', for: fieldId }, label), input, !long && recent);
  }

  // ---------- save ----------
  const after = h('p', { 'aria-live': 'polite' }), save = h('button', { class: 'cta', type: 'submit' });
  const problem = h('p', { class: 'error', role: 'alert', hidden: true });

  function missing() {
    if (form.when === 'other' && !form.date) return ['צריך לבחור תאריך, או לסמן ״בלי תאריך״.', dateInput];
    if (evaluate(form)) {
      const n = evaluate(form).hours;
      return n > LIMITS.hours ? ['המספר הזה גדול מדי.', academic.input] : null;
    }
    if (form.mode === 'academic') return ['צריך מספר גדול מאפס, למשל 2 או 1.5.', academic.input];
    if (form.mode === 'regular') return ['צריך משך גדול מאפס, למשל שעה ו־30 דקות.', hours.input];
    if (parseTime(form.start) === null) return ['חסרה שעת ההתחלה.', start.input];
    if (parseTime(form.end) === null) return ['חסרה שעת הסיום.', end.input];
    return ['שעת הסיום זהה לשעת ההתחלה.', end.input];
  }

  function refresh() {
    datePicker.hidden = form.when !== 'other';
    datePicker.classList.toggle('is-empty', !form.date);
    const date = chosenDate();
    dateNote.textContent = date === null ? 'הדיווח יישמר בלי תאריך.' : date === undefined ? '' : date > isoDay() ? `${longDate(date)}. התאריך הזה עוד לא הגיע.` : longDate(date);
    dateNote.hidden = !dateNote.textContent;

    for (const [mode, el] of Object.entries(panels)) el.hidden = mode !== form.mode;
    let v = evaluate(form);
    // Rounding down to nothing would erase the session, so that choice is closed.
    const o = v?.converted ? roundingOptions(v.minutes) : null;
    if (o && form.rounding === 'down' && o.down === 0) { form.rounding = 'none'; rounds[0].el.querySelector('input').checked = true; v = evaluate(form); }
    rounding.hidden = !o?.fraction;
    if (o?.fraction) for (const r of rounds) { r.b.textContent = num(o[r.key]); r.el.querySelector('input').disabled = r.key === 'down' && o.down === 0; }

    result.replaceChildren(...explain(form, v, o));
    const bad = missing();
    save.textContent = old ? 'שמירת השינויים' : v && !bad ? `הוספת ${academicPhrase(v.hours)}` : 'הוספת הדיווח';
    if (v) {
      const t = totals({ ...into(), reports: [...others(), { hours: v.hours }] });
      after.textContent = `${old ? 'אחרי השינוי' : 'אחרי הדיווח'}: ${num(t.done)} מתוך ${num(t.goal)}`;
    }
    after.hidden = !v;
    problem.hidden = !(tried && bad);
    if (tried && bad) problem.textContent = bad[0];
  }

  async function submit(e) {
    e.preventDefault();
    start.settle(); end.settle();                                       // the save button does not take the focus on iPhone
    const bad = missing();
    if (bad) { tried = true; refresh(); bad[1].focus(); bad[1].scrollIntoView({ block: 'center' }); return; }
    const v = evaluate(form), window = form.mode === 'window';
    const data = { date: chosenDate(), mode: form.mode, hours: v.hours, minutes: v.converted ? v.minutes : null, rounding: v.converted ? form.rounding : 'none', start: window ? form.start : null, end: window ? form.end : null, place: form.place, subject: form.subject, notes: form.notes };
    document.activeElement?.blur();
    if (old) {
      if (!app.attempt(() => store.update(old.id, data, chosen))) return;
      app.guard = null; app.lit.add(old.id);
      app.back();
      toast(chosen === origin.id ? 'הדיווח עודכן.' : `הדיווח עבר אל: ${named(into().name)}`);
      return;
    }
    const before = totals(into()), added = app.attempt(() => store.add(data, chosen));
    if (!added) return;
    app.guard = null; app.lit.add(added.id); app.holdBack = added.id;
    await app.home();
    pour(app, added, before);
  }

  function remove() {
    const gone = app.attempt(() => store.remove(old.id));
    if (!gone) return;
    app.guard = null;
    app.back();
    toast('הדיווח נמחק.', { action: 'ביטול', onAction: () => { app.lit.add(old.id); app.attempt(() => store.restore(gone)); } });
  }

  const el = h('section', { class: 'leaf task' },
    h('header', { class: 'bar' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'חזרה', onclick: () => app.back() }, icon('back', 26)),
      h('h1', { tabindex: -1 }, old ? 'עריכת דיווח' : 'דיווח חדש'), h('span', { class: 'icon-btn' })),
    h('form', { novalidate: true, onsubmit: submit }, which, when, amount, rounding, details,
      old && h('div', { class: 'danger-zone' }, h('button', { type: 'button', class: 'btn', onclick: remove }, icon('trash', 22), 'מחיקת הדיווח')),
      h('div', { class: 'save-bar' }, problem, after, save)));
  refresh();
  return {
    el, board: 'report',
    shown() { app.guard = () => ['place', 'subject', 'notes', 'start', 'end'].some(k => form[k].trim() !== first[k].trim()); },
  };
}

function explain(form, v, o) {
  if (form.mode === 'academic') return [h('b', {}, 'שעה אקדמית = 45 דקות.'), v && v.hours !== 1 ? ` ${academicPhrase(v.hours)} = ${durationPhrase(v.minutes)}.` : ''];
  const night = form.mode === 'window' && crossesMidnight(form.start, form.end) ? ' המפגש נגמר אחרי חצות.' : '';
  if (!v) return form.mode === 'window' ? [windowMinutes(form.start, form.end) === 0 ? 'שעת הסיום זהה לשעת ההתחלה.' : 'הזמן יומר כאן לשעות אקדמיות של 45 דקות.'] : ['שעה רגילה = 60 דקות. ההמרה לשעות אקדמיות תופיע כאן.'];
  return [h('b', {}, `${v.minutes === 60 ? 'שעה רגילה' : durationPhrase(v.minutes)} = ${academicPhrase(o.exact)}.`), o.fraction ? '' : ' יוצא עגול.', night];
}

function radio(name, value, checked, look, onPick, ...content) {
  const id = uid('r');
  const input = h('input', { type: 'radio', class: 'radio', name, id, value, checked, onchange: onPick });
  return h('span', { class: 'pick' }, input, h('label', { class: look, for: id }, ...content));
}

function stepper({ label, value, step, onInput, carry }) {
  const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', maxlength: 6, value, 'aria-label': label, onfocus: () => input.select(), oninput: () => onInput(input.value), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } } });
  const set = v => { input.value = v; onInput(v); };
  const nudge = dir => {
    const special = carry?.(dir);
    if (special !== null && special !== undefined) { set(special); return; }
    const n = parseNumber(input.value) ?? 0;
    // Steps land on whole marks: 1.5 goes to 2 or to 1.
    set(num(Math.max(0, dir > 0 ? (Math.floor(n / step + 1e-9) + 1) * step : (Math.ceil(n / step - 1e-9) - 1) * step)).replace(',', ''));
  };
  return { input, set, el: h('div', { class: 'stepper' },
    h('button', { type: 'button', 'aria-label': `פחות ${label}`, onclick: () => nudge(-1) }, icon('minus', 26)), input,
    h('button', { type: 'button', 'aria-label': `עוד ${label}`, onclick: () => nudge(1) }, icon('plus', 26))) };
}
