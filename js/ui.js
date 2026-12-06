// Panel building blocks: number controls, segmented controls, menus, cards,
// the working, ordered pairs in their colors, stacked fractions, and numbers
// that count to their new values.

import { DURATION, EASE } from './config.js';
import { formatNumber, parseNumber, MINUS } from './math.js';
import { mixedNumber } from './fractions.js';
import { tween, reducedMotion } from './anim.js';

export const CSS_EASE = `cubic-bezier(${EASE.join(', ')})`;
const SVG_NS = 'http://www.w3.org/2000/svg';

export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  setAttrs(node, attrs);
  for (const child of children.flat()) {
    if (child != null && child !== false) node.append(child);
  }
  return node;
}

export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  setAttrs(node, attrs);
  for (const child of children.flat()) {
    if (child != null && child !== false) node.append(child);
  }
  return node;
}

function setAttrs(node, attrs) {
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    if (key === 'class') node.setAttribute('class', value);
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
}

export const ICONS = {
  minus: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7h10"/></svg>',
  plus: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7h10M7 2v10"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  dash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>',
};

let nextId = 0;

// − n +  in one pill, with a "Use 0 to 10" bubble under it.
// Holding − or + repeats after a short delay, then speeds up. Typing applies
// on Enter or click-away. ↑ and ↓ in the field step, Escape undoes.
// A hidden number shows "?" and locks its buttons until Reveal.
// onChange(value) runs when the teacher changes it (not for set()).
export function stepper({ name, value, min = 0, max = 10, step = 1, hidden = false, onChange }) {
  const input = h('input', {
    class: 'num', id: `num-${nextId++}`, type: 'text', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', 'aria-label': name,
  });
  const minus = h('button', { class: 'step', tabindex: '-1', 'aria-label': `${name} down`, html: ICONS.minus });
  const plus = h('button', { class: 'step', tabindex: '-1', 'aria-label': `${name} up`, html: ICONS.plus });
  const error = h('div', { class: 'field-error', role: 'status' });
  const root = h('div', { class: 'stepper' }, minus, input, plus, error);
  let current = Number(value);
  let isHidden = false;
  let errorTimer = null;
  const range = () => `Use ${formatNumber(min)} to ${formatNumber(max)}`;
  error.textContent = range();

  const show = () => {
    input.dataset.value = String(current);
    input.value = isHidden ? '?' : formatNumber(current);
    minus.disabled = isHidden || current - step < min - 1e-9;
    plus.disabled = isHidden || current + step > max + 1e-9;
  };
  const hideError = () => {
    clearTimeout(errorTimer);
    error.classList.remove('is-on');
  };
  const showError = (text = range()) => {
    error.textContent = text;
    error.classList.add('is-on');
    clearTimeout(errorTimer);
    errorTimer = setTimeout(hideError, 2500);
  };
  const clampToStep = (v) => {
    const s = Math.round((v - min) / step) * step + min;
    return Math.min(max, Math.max(min, s));
  };
  const commit = (next) => {
    next = clampToStep(next);
    if (next === current) {
      show();
      return false;
    }
    current = next;
    show();
    onChange?.(next);
    return true;
  };
  const stepBy = (dir) => !isHidden && commit(current + dir * step);

  const holdable = (button, dir) => {
    let timer = null;
    let fromPointer = false;
    const stop = () => {
      clearTimeout(timer);
      timer = null;
    };
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || button.disabled) return;
      fromPointer = true;
      stop();
      if (!stepBy(dir)) return;
      let delay = 150;
      const repeat = () => {
        if (!stepBy(dir)) return stop();
        delay = Math.max(28, delay * 0.86);
        timer = setTimeout(repeat, delay);
      };
      timer = setTimeout(repeat, 420);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(type, stop);
    button.addEventListener('pointerup', () => setTimeout(() => { fromPointer = false; }, 0));
    button.addEventListener('click', () => {
      if (!fromPointer) stepBy(dir);
    });
  };
  holdable(minus, -1);
  holdable(plus, 1);

  const apply = (fromEnter) => {
    if (isHidden) return;
    const typed = parseNumber(input.value, min, max);
    if (typed == null || Math.abs(clampToStep(typed) - typed) > 1e-9) {
      if (input.value.trim() !== formatNumber(current)) showError(typed == null ? range() : `Count by ${formatNumber(step)}`);
      if (fromEnter) input.select();
      else show();
      return;
    }
    hideError();
    commit(typed);
    if (fromEnter) input.select();
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      apply(true);
    } else if (event.key === 'Escape') {
      hideError();
      show();
      input.blur();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      stepBy(event.key === 'ArrowUp' ? 1 : -1);
      input.select();
    }
  });
  input.addEventListener('input', hideError);
  input.addEventListener('blur', () => apply(false));
  input.addEventListener('focus', () => requestAnimationFrame(() => {
    if (document.activeElement === input) input.select();
  }));

  root.input = input;
  Object.defineProperty(root, 'value', { get: () => current });
  // From code: no onChange
  root.set = (next) => {
    hideError();
    current = clampToStep(next);
    show();
  };
  root.setRange = (lo, hi, by = step) => {
    min = lo;
    max = hi;
    step = by;
    error.textContent = range();
    current = clampToStep(current);
    show();
  };
  root.setHidden = (on) => {
    isHidden = on;
    input.readOnly = on;
    input.classList.toggle('is-hidden', on);
    root.classList.toggle('is-locked', on);
    hideError();
    show();
  };
  root.stepBy = stepBy;
  root.setHidden(hidden);
  return root;
}

// A labeled number row: "x  [− 3 +]". dot: 'x' or 'y' puts a dot in that color before the label.
export function numberRow(label, control, { dot = null, cls = '' } = {}) {
  return h('div', { class: `num-row ${cls}` },
    h('span', { class: `num-label${dot ? ` dot ${dot}` : ''}` }, label),
    control);
}

// Segmented control (also the mode tabs). options: [[value, label], …].
// Returns { el, set(value, animate), value, setDisabled(value, on) }.
export function segmented(options, value, onChange, { label = '', role = 'radiogroup', repeat = false, cls = '', title = null } = {}) {
  const itemRole = role === 'tablist' ? 'tab' : 'radio';
  const el = h('div', { class: `seg ${cls}`, role, 'aria-label': label, title });
  for (const [v, text, extra = {}] of options) el.append(h('button', { role: itemRole, 'data-value': v, ...extra }, text));
  return initSegmented(el, value, onChange, { repeat });
}

export function initSegmented(seg, value, onChange, { repeat = false } = {}) {
  const thumb = h('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  seg.prepend(thumb);
  const buttons = [...seg.querySelectorAll('button')];
  const stateAttr = seg.getAttribute('role') === 'tablist' ? 'aria-selected' : 'aria-checked';
  let current = String(value);

  function place(animate) {
    const button = buttons.find((b) => b.dataset.value === current && !b.hidden);
    thumb.style.opacity = button ? '' : '0';
    if (!button) return;
    thumb.classList.toggle('animate', animate && !reducedMotion());
    thumb.style.width = `${button.offsetWidth}px`;
    thumb.style.transform = `translateX(${button.offsetLeft}px)`;
  }
  function set(next, animate = true) {
    current = String(next);
    for (const b of buttons) b.setAttribute(stateAttr, String(b.dataset.value === current));
    place(animate);
  }
  for (const b of buttons) {
    b.addEventListener('click', () => {
      if (b.dataset.value === current && !repeat) return;
      set(b.dataset.value);
      onChange?.(current);
    });
  }
  new ResizeObserver(() => place(false)).observe(seg);
  set(current, false);
  return {
    el: seg,
    set,
    place,
    get value() { return current; },
    setDisabled(name, on) {
      const button = buttons.find((b) => b.dataset.value === name);
      if (button) button.disabled = on;
    },
    setLabel(name, text) {
      const button = buttons.find((b) => b.dataset.value === name);
      if (button) button.textContent = text;
      place(false);
    },
    setShown(name, on) {
      const button = buttons.find((b) => b.dataset.value === name);
      if (button) button.hidden = !on;
      place(false);
    },
  };
}

// A menu (a native select, styled). options: [[value, label], …]
export function select(options, value, onChange, { label = '' } = {}) {
  const sel = h('select', { 'aria-label': label });
  const fill = (opts) => {
    sel.replaceChildren(...opts.map(([v, text]) => h('option', { value: v }, text)));
  };
  fill(options);
  sel.value = String(value);
  sel.addEventListener('change', () => {
    sel.blur(); // so the shortcuts work again right away
    onChange?.(sel.value);
  });
  const el = h('label', { class: 'select' }, sel);
  el.select = sel;
  el.setOptions = (opts, v) => {
    fill(opts);
    sel.value = String(v);
  };
  Object.defineProperty(el, 'value', { get: () => sel.value, set: (v) => { sel.value = String(v); } });
  return el;
}

export function button(label, onClick, { primary = false, title = null, cls = '', icon = null, pressed = null } = {}) {
  const el = h('button', {
    class: `btn${primary ? ' primary' : ''}${icon ? ' icon-only' : ''}${cls ? ` ${cls}` : ''}`,
    title,
    'aria-label': icon ? label : null,
    'aria-pressed': pressed == null ? null : String(pressed),
    html: icon ?? null,
  });
  if (!icon) el.textContent = label;
  el.addEventListener('click', (event) => onClick?.(event));
  return el;
}

export function field(label, control) {
  return h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), control.el ?? control);
}

export const row = (...children) => h('div', { class: 'row' }, ...children);
export const group = (...children) => h('div', { class: 'group' }, ...children);

// Shrinks a line of math that is wider than its column, so it never runs
// past the edge. Lines that fit are left alone. The scale eases.
export function fitWidth(el) {
  const room = el.clientWidth;
  const need = el.scrollWidth;
  const k = room && need > room + 0.5 ? Math.floor((room / need) * 1000) / 1000 : 1;
  if (el.fitScale === k) return;
  el.fitScale = k;
  el.classList.add('fit');
  el.style.transform = k < 1 ? `scale(${k})` : '';
}
export const FIT_LINES = '.work-math, .card-value, .card-work, .callout-text, .progress, .prompt-line';

export function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  return (el.tagName === 'INPUT' && !el.readOnly) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

export const plural = (n, one, many) => (Math.abs(n) === 1 ? one : many);

// ---------- The math the class reads ----------

// A number in the x or y color: num(3, 'x')
export function num(value, axis = null, cls = '') {
  return h('span', { class: `n${axis ? ` ${axis}` : ''}${cls ? ` ${cls}` : ''}` }, typeof value === 'number' ? formatNumber(value) : value);
}

// "(3, 5)": the 3 in the x color, the 5 in the y color. A number that is
// null shows "?" in the accent color.
export function pair(x, y, { cls = '' } = {}) {
  const part = (v, axis) => (v == null ? h('span', { class: 'n q' }, '?') : num(v, axis));
  return h('span', { class: `pair${cls ? ` ${cls}` : ''}` }, '(', part(x, 'x'), ', ', part(y, 'y'), ')');
}

// Find's tokens ({ x: 2 } an x number, { y: 5 } a y number) as colored spans
export function tokens(list) {
  return [list].flat().map((t) => {
    if (t == null) return '';
    if (typeof t === 'number') return num(t);
    if (typeof t === 'string') return t;
    if ('x' in t) return num(t.x, 'x');
    if ('y' in t) return num(t.y, 'y');
    return '';
  });
}

// A stacked fraction: a small numerator over a bar over a denominator, with
// a whole number beside it for a mixed number (1 3/8). Built from plain
// digits, so it never depends on the font having ½ or ⅛.
export function fraction(f, { cls = '' } = {}) {
  const { sign, whole, num: n, den } = mixedNumber(f);
  return h('span', { class: `frac${cls ? ` ${cls}` : ''}`, 'aria-label': `${sign < 0 ? 'minus ' : ''}${whole ? `${whole} ` : ''}${n ? `${n}/${den}` : ''}`.trim() || '0' },
    sign < 0 ? h('span', { class: 'frac-whole' }, MINUS) : null,
    whole || !n ? h('span', { class: 'frac-whole' }, String(whole)) : null,
    n ? h('span', { class: 'frac-part' }, h('span', { class: 'frac-num' }, String(n)), h('span', { class: 'frac-den' }, String(den))) : null);
}

// The question the class is answering, in one short sentence
export function prompt(...parts) {
  return h('p', { class: 'prompt' }, ...parts);
}

// One step of the working: a small label over a line of math. Returns the
// row with .label and .math, and setMath(...parts).
export function workRow(label, ...math) {
  const labelEl = h('span', { class: 'work-label' }, label);
  const mathEl = h('p', { class: 'work-math' }, ...math);
  const el = h('div', { class: 'work' }, labelEl, mathEl);
  el.label = labelEl;
  el.math = mathEl;
  el.setLabel = (text) => { labelEl.textContent = text; };
  el.setMath = (...parts) => {
    mathEl.replaceChildren(...parts.flat(Infinity));
    fitWidth(mathEl);
  };
  el.setShown = (on) => el.classList.toggle('is-shown', on);
  el.classList.add('seq');
  return el;
}

// The answer card: a small label, a big value, and a line under it. Before
// the answer it's dashed and reads "?"; on() fills it with the highlighter.
export function card({ label = '', value = '?', sub = '' } = {}) {
  const labelEl = h('span', { class: 'card-label' }, label);
  const valueEl = h('p', { class: 'card-value' }, value);
  const subEl = h('p', { class: 'card-work' }, sub);
  const el = h('div', { class: 'card answer is-off' }, h('div', { class: 'card-main' }, labelEl, valueEl), subEl);
  el.setLabel = (text) => { labelEl.replaceChildren(...[text].flat()); };
  el.setValue = (...parts) => {
    valueEl.replaceChildren(...parts.flat(Infinity));
    fitWidth(valueEl);
  };
  el.setSub = (...parts) => {
    subEl.replaceChildren(...parts.flat(Infinity));
    fitWidth(subEl);
  };
  el.setOn = (on) => el.classList.toggle('is-off', !on);
  el.value = valueEl;
  el.sub = subEl;
  return el;
}

// A number that counts to its new value. Returns the span with set(n, animate).
export function counter(value = 0, { axis = null, format = formatNumber } = {}) {
  const el = num(format(value), axis);
  let shown = value;
  let tw = null;
  el.set = (next, animate = true) => {
    tw?.cancel();
    const from = shown;
    shown = next;
    if (!animate || from === next || reducedMotion()) {
      el.textContent = format(next);
      return;
    }
    tw = tween(DURATION.count, (t) => {
      el.textContent = format(Math.round(from + (next - from) * t));
    });
  };
  Object.defineProperty(el, 'current', { get: () => shown });
  return el;
}

// Moves the children of container from where they were to where they are
// after change() runs, so nothing on the Found shelf jumps.
export function flip(container, change) {
  const before = new Map([...container.children].map((el) => [el, el.getBoundingClientRect()]));
  change();
  if (reducedMotion()) return;
  for (const el of container.children) {
    const was = before.get(el);
    if (!was) continue;
    const now = el.getBoundingClientRect();
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: DURATION.move, easing: CSS_EASE });
  }
}

// A copy of some text that glides across the page from one place to another
// (a table cell's number flying to its axis). from and to are client points
// (the center of the text). Returns the animation's finished promise.
export function glide(content, from, to, { cls = '', ms = 450, fontSize = null } = {}) {
  const el = h('div', { class: `glide ${cls}` }, content);
  if (fontSize) el.style.fontSize = fontSize;
  document.body.append(el);
  const r = el.getBoundingClientRect();
  const place = (p) => `translate(${p.x - r.width / 2}px, ${p.y - r.height / 2}px)`;
  if (reducedMotion() || ms <= 0) {
    el.remove();
    return Promise.resolve();
  }
  const anim = el.animate([{ transform: place(from) }, { transform: place(to) }], { duration: ms, easing: CSS_EASE, fill: 'forwards' });
  return anim.finished.then(() => el.remove(), () => el.remove());
}

export const center = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
