// Line plot (5.MD.B.2): X's stack over a number line marked in halves,
// quarters or eighths, then Reveal answers the question. "Share it out"
// evens the X's out, one pair at a time, until every X is the fair share.

import { LINEPLOT, MARKS, STEP_WORDS } from '../config.js';
import { h, svg as S, button, group, field, select, segmented, card, fraction, prompt, workRow, ICONS, plural } from '../ui.js';
import {
  simplify, valueOf, compare, key, toSteps, fromSteps, mixedNumber, stepFor, stacks, total, sum, fairShare, shareMoves, spread, lineRange, randomDataSet, same,
  parseData, formatData,
} from '../fractions.js';
import { gridAxes, MINUS } from '../math.js';
import { play, span, settle, lerp, passed } from '../anim.js';
import * as sound from '../sound.js';
import { nextOf } from './shared.js';

const ASKS = { share: 'Share it out', total: 'Total', spread: 'Most minus least' };
const DIFFICULTIES = { halves: 'Halves', quarters: 'Quarters', eighths: 'Eighths', mixed: 'Mixed' };
const smooth = (p) => p * p * (3 - 2 * p);

// A fraction drawn in SVG from plain digits: a whole number, and a small
// numerator over a bar over a denominator. Centered on x = 0, with its
// baseline at y = 0. Returns { g, w }.
function fracSvg(f, size, { cls = '', sign = '' } = {}) {
  const { sign: neg, whole, num, den } = mixedNumber(f);
  const g = S('g', { class: `lp-f ${cls}` });
  const small = size * 0.66;
  const digit = 0.6;
  const signText = sign || (neg < 0 ? MINUS : '');
  const signW = signText ? size * 0.62 : 0;
  const showWhole = whole || !num;
  const wholeW = showWhole ? String(whole).length * size * digit : 0;
  const fracW = num ? Math.max(String(num).length, String(den).length) * small * digit + size * 0.12 : 0;
  const gap = showWhole && num ? size * 0.14 : 0;
  const w = signW + wholeW + gap + fracW;
  let x = -w / 2;
  if (signText) {
    g.append(S('text', { x: x + signW / 2, y: 0, 'text-anchor': 'middle', style: `font-size:${size}px` }, signText));
    x += signW;
  }
  if (showWhole) {
    g.append(S('text', { x: x + wholeW / 2, y: 0, 'text-anchor': 'middle', style: `font-size:${size}px` }, String(whole)));
    x += wholeW + gap;
  }
  if (num) {
    const cx = x + fracW / 2;
    const mid = -size * 0.36;
    g.append(
      S('text', { x: cx, y: mid - size * 0.09, 'text-anchor': 'middle', style: `font-size:${small}px` }, String(num)),
      S('line', { class: 'lp-bar', x1: cx - fracW / 2 + size * 0.05, x2: cx + fracW / 2 - size * 0.05, y1: mid, y2: mid }),
      S('text', { x: cx, y: mid + small * 0.86, 'text-anchor': 'middle', style: `font-size:${small}px` }, String(den)),
    );
  }
  return { g, w };
}

// "eighths", "quarter" and so on
const stepWord = (step, n) => {
  const [one, many] = STEP_WORDS[step] ?? [`1/${step}`, `1/${step}s`];
  return plural(n, one, many);
};

export function createLinePlotMode(ctx) {
  const { stage, layer, controls, out, params } = ctx;
  let ask = 'share';
  let difficulty = 'quarters';
  let marks = 4;
  let hide = 'none';
  let items = [];        // { id, value, shown, seq }: the data, in strip order
  let nextId = 1;
  let seq = 0;           // the order X's arrive on a stack
  let revealed = false;
  let after = null;      // the X's values after a share-out: Map id → value
  let current = null;
  let reveal = null;     // what the reveal has drawn: { kind, t } for redraws

  // The beakers example from the spec: 1/4, 1/2 ×3, 3/4 ×3 and 1
  const SAMPLE = [[1, 4], [1, 2], [1, 2], [1, 2], [3, 4], [3, 4], [3, 4], [1, 1]];
  let held = null; // the line's ends while X's are changed by hand (see range)
  function setData(values, { step = null } = {}) {
    held = null;
    items = values.map((value) => ({ id: nextId++, value: simplify(value), shown: false, seq: 0 }));
    if (step) setMarks(Math.max(2, Math.min(8, step)));
  }
  if (ctx.worst) {
    // The largest random data set: 12 values from 1/8 to 2, five of them mixed
    // numbers, eight stacks, and a share-out of 10 moves. Fixed, so every check
    // sees the same picture.
    setData([[3, 8], [2, 1], [1, 1], [1, 1], [1, 8], [3, 2], [1, 2], [13, 8], [1, 2], [13, 8], [3, 2], [7, 4]]);
    marks = 8;
  } else {
    setData(SAMPLE);
    marks = 8;
  }
  // `?data=1/2,3/4,1-1/4` starts with a class's own data
  const linked = params.has('data') ? parseData(params.get('data')) : {};
  if (linked.values) {
    setData(linked.values);
    marks = Math.min(8, stepFor(linked.values));
  }
  if (params.get('ask') in ASKS) ask = params.get('ask');

  // ---------- Left column ----------

  const askMenu = select(Object.entries(ASKS), ask, (v) => setAsk(v), { label: 'Ask' });
  const diffMenu = select(Object.entries(DIFFICULTIES), difficulty, (v) => {
    difficulty = v;
    randomData();
  }, { label: 'Kind of random data' });
  const marksMenu = select(Object.entries(MARKS), String(marks), (v) => setMarks(Number(v), { fromMenu: true }), { label: 'Marks' });
  const primary = button('Plot', () => main(), { primary: true, title: 'Plot (Space)' });
  const undoBtn = button('Undo the newest X', () => undo(), { icon: ICONS.undo, title: 'Undo the newest X (Z)' });
  const hideSeg = segmented([['none', 'Nothing'], ['answer', 'Answer']], hide, (v) => setHide(v), { label: 'Hide', title: 'Hide (H)' });

  // Type data: the class's own values, in a box that opens under the button
  const typeBtn = button('Type data', () => openTyping(!typing), { title: 'Type in your class’s own data', pressed: false });
  const dataBox = h('textarea', {
    class: 'data-box', rows: 3, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Data values',
    placeholder: '1/2, 3/4, 3/4, 1 1/4',
  });
  const dataNote = h('div', { class: 'data-note', role: 'status', 'aria-live': 'polite' });
  const typePanel = h('div', { class: 'data-panel' },
    dataBox,
    dataNote,
    h('div', { class: 'row' }, button('Use these', () => useTyped()), button('Cancel', () => openTyping(false, { focus: true }))),
  );

  controls.append(
    field('Ask', askMenu),
    group(
      h('div', { class: 'row' }, button('Random data', () => randomData(), { title: 'Random data (R)' }), diffMenu),
      typeBtn,
      typePanel,
      primary,
      h('div', { class: 'row' }, undoBtn, button('Clear', () => clearAll())),
    ),
    field('Marks', marksMenu),
    field('Hide', hideSeg),
  );

  // ---------- Right column ----------

  const question = prompt();
  const answer = card({ label: 'X’s' });
  const rows = [workRow(''), workRow(''), workRow('')];
  const working = h('div', { class: 'work-list' }, ...rows);
  out.append(question, answer, working);

  // ---------- Stage ----------

  const root = S('g', { class: 'lineplot' });
  const titleEl = S('text', { class: 'lp-title' });
  const lineG = S('g');
  const countsG = S('g');
  const stripG = S('g');
  const xsG = S('g');
  const fxG = S('g');
  root.append(lineG, countsG, titleEl, stripG, xsG, fxG);
  layer.el.append(root);
  const xEls = new Map();   // id → X group
  const chipEls = new Map(); // id → chip group

  const values = () => items.map((it) => it.value);
  const shownItems = () => items.filter((it) => it.shown);
  const step = () => Math.max(marks, stepFor(values().length ? values() : [[1, 2]]));

  // The line's ends, in numbers. While X's are added, taken away or cleared
  // by hand, the line holds still, so the next click lands where it points.
  // New data fits the line to itself again.
  function range() {
    if (held && values().every((v) => valueOf(v) >= held[0] - 1e-9 && valueOf(v) <= held[1] + 1e-9)) return held;
    held = null;
    const [lo, hi] = lineRange(values());
    return [valueOf(lo), valueOf(hi)];
  }
  const hold = () => { held = range(); };

  // Where things go, in stage px
  function geo() {
    const u = stage.u;
    const W = stage.W;
    const H = stage.H;
    const [lo, hi] = range();
    const left = 90 * u;
    const right = W - 90 * u;
    const story = ctx.story();
    const lineY = H - stage.pauseRoom - (story?.line ? 150 : 112) * u;
    const X = (v) => left + ((v - lo) / (hi - lo)) * (right - left);
    const stripTop = 34 * u;
    const markPx = (right - left) / Math.max(1, (hi - lo) * marks);
    // xs, the X's size (1 = full), is set by spacingFor
    return { u, W, H, lo, hi, left, right, lineY, X, stripTop, story, markPx, xs: 1 };
  }

  // The chips in the strip: as many to a row as fit, centered
  function stripLayout(g) {
    const size = 30 * g.u;
    const pad = 14 * g.u;
    const gapX = 10 * g.u;
    const chipH = 54 * g.u;
    const widths = items.map((it) => fracSvg(it.value, size).w + 2 * pad);
    const rowsOut = [];
    let cur = [];
    let width = 0;
    const room = g.W - 120 * g.u;
    items.forEach((it, i) => {
      const w = widths[i];
      if (cur.length && width + gapX + w > room) {
        rowsOut.push({ cur, width });
        cur = [];
        width = 0;
      }
      width += (cur.length ? gapX : 0) + w;
      cur.push(i);
    });
    if (cur.length) rowsOut.push({ cur, width });
    const pos = new Map();
    rowsOut.forEach((r, ri) => {
      let x = (g.W - r.width) / 2;
      for (const i of r.cur) {
        pos.set(items[i].id, { x: x + widths[i] / 2, y: g.stripTop + ri * (chipH + 8 * g.u) + chipH / 2, w: widths[i], h: chipH });
        x += widths[i] + gapX;
      }
    });
    const bottom = g.stripTop + rowsOut.length * (chipH + 8 * g.u);
    return { pos, bottom };
  }

  // Each shown X's place: its value's tick, stacked by when it arrived
  function xPlaces(g, state, spacing) {
    const bySeq = [...state.entries()].sort((a, b) => a[1].seq - b[1].seq);
    const height = new Map();
    const out = new Map();
    for (const [id, s] of bySeq) {
      const k = key(s.value);
      const slot = height.get(k) ?? 0;
      height.set(k, slot + 1);
      out.set(id, { x: g.X(valueOf(s.value)), y: g.lineY - (16 + 16 * g.xs) * g.u - slot * spacing, slot, s: g.xs });
    }
    return out;
  }
  const stateNow = () => new Map(shownItems().map((it) => [it.id, { value: after?.get(it.id) ?? it.value, seq: it.seq }]));

  // How far apart X's stack. A full-size X needs 36u between marks and 40u
  // between rows; with less (a class's data in eighths, a tall stack), every
  // X shrinks alike, down to 0.4, and g.xs says how much.
  function spacingFor(g, strip, tallest) {
    const room = g.lineY - 32 * g.u - (strip.bottom + 40 * g.u);
    const fit = Math.max(10 * g.u, Math.min(44 * g.u, room / Math.max(1, tallest - 1 + 0.6)));
    g.xs = Math.max(0.4, Math.min(1, g.markPx / (36 * g.u), fit / (40 * g.u)));
    return Math.min(fit, 44 * g.u * g.xs);
  }
  function tallestStack() {
    const all = stacks(values());
    const most = Math.max(1, ...all.map((s) => s.count));
    return ask === 'share' ? Math.max(most, items.length) : most;
  }

  // ---------- Drawing ----------

  function drawLine(g) {
    const u = g.u;
    const ticks = [];
    const lo = Math.round(g.lo * marks);
    const hi = Math.round(g.hi * marks);
    for (let k = lo; k <= hi; k++) ticks.push(k);
    const spacingPx = (g.right - g.left) / Math.max(1, hi - lo);
    // Number every mark if the widest number fits between them with room to
    // spare; else every other mark, then every half, then the whole numbers
    const widest = Math.max(...ticks.map((k) => fracSvg(fromSteps(k, marks), (k % marks === 0 ? 36 : 34) * u).w));
    const every = [1, 2, 4, 8].find((e) => marks % e === 0 && (e === marks || spacingPx * e >= widest + 18 * u)) ?? marks;
    const label = (k) => k % marks === 0 || k % every === 0;
    const els = [S('line', { class: 'lp-line', x1: g.left - 24 * u, x2: g.right + 24 * u, y1: g.lineY, y2: g.lineY })];
    for (const k of ticks) {
      const v = k / marks;
      const x = g.X(v);
      const whole = k % marks === 0;
      const hit = S('rect', { class: 'lp-hit', x: x - Math.min(spacingPx, 40 * u) / 2, y: g.lineY - 60 * u, width: Math.min(spacingPx, 40 * u), height: 120 * u });
      hit.addEventListener('click', () => addAt(fromSteps(k, marks)));
      els.push(hit, S('line', { class: `lp-tick${whole ? ' whole' : ''}`, x1: x, x2: x, y1: g.lineY - (whole ? 16 : 11) * u, y2: g.lineY + (whole ? 16 : 11) * u }));
      if (label(k)) {
        const f = fracSvg(fromSteps(k, marks), (whole ? 36 : 34) * u, { cls: `lp-label${whole ? ' whole' : ''}` });
        f.g.setAttribute('transform', `translate(${x},${g.lineY + (whole ? 58 : 64) * u})`);
        els.push(f.g);
      }
    }
    lineG.replaceChildren(...els);
    titleEl.textContent = g.story?.line?.title ?? '';
    titleEl.setAttribute('x', (g.left + g.right) / 2);
    titleEl.setAttribute('y', g.lineY + 128 * u);
  }

  function drawStrip(g, strip) {
    const used = new Set(chipEls.keys());
    for (const it of items) {
      used.delete(it.id);
      let el = chipEls.get(it.id);
      if (!el) {
        el = S('g', { class: 'lp-chip' });
        chipEls.set(it.id, el);
        stripG.append(el);
      }
      const p = strip.pos.get(it.id);
      const f = fracSvg(it.value, 30 * g.u);
      el.replaceChildren(S('rect', { x: -p.w / 2, y: -p.h / 2, width: p.w, height: p.h, rx: 12 * g.u }), f.g);
      f.g.setAttribute('transform', `translate(0,${11 * g.u})`);
      el.home = p;
      el.setAttribute('transform', `translate(${p.x},${p.y})`);
      el.classList.toggle('is-used', it.shown);
    }
    for (const id of used) {
      chipEls.get(id).remove();
      chipEls.delete(id);
    }
  }

  function xGlyph(u) {
    const a = 14 * u;
    return S('path', { class: 'lp-x', d: `M${-a},${-a}L${a},${a}M${-a},${a}L${a},${-a}` });
  }
  function syncXs(g) {
    const used = new Set(xEls.keys());
    for (const it of items) {
      used.delete(it.id);
      let el = xEls.get(it.id);
      if (!el) {
        el = S('g', { class: 'lp-xg' }, S('rect', { class: 'lp-hitx' }), xGlyph(g.u));
        el.addEventListener('click', (event) => {
          event.stopPropagation();
          removeItem(it.id);
        });
        xEls.set(it.id, el);
        xsG.append(el);
      }
      const r = el.firstChild;
      r.setAttribute('x', -22 * g.u);
      r.setAttribute('y', -22 * g.u);
      r.setAttribute('width', 44 * g.u);
      r.setAttribute('height', 44 * g.u);
      el.lastChild.replaceWith(xGlyph(g.u));
      el.style.visibility = it.shown ? '' : 'hidden';
    }
    for (const id of used) {
      xEls.get(id).remove();
      xEls.delete(id);
    }
  }

  function placeXs(places, { scale = null } = {}) {
    for (const [id, p] of places) {
      const el = xEls.get(id);
      if (!el) continue;
      const s = (scale?.get(id) ?? 1) * (p.s ?? 1);
      el.setAttribute('transform', `translate(${p.x},${p.y})${s !== 1 ? ` scale(${s})` : ''}`);
    }
  }

  // Each stack's count, faintly, under its label (after the last X lands)
  function drawCounts(g, on) {
    if (!on) {
      countsG.replaceChildren();
      return;
    }
    const size = 24 * g.u * Math.max(0.6, g.xs);
    countsG.replaceChildren(...stacks(shownItems().map((it) => after?.get(it.id) ?? it.value)).map((s) => S('text', {
      class: 'lp-count', x: g.X(valueOf(s.value)), y: g.lineY + 98 * g.u, style: `font-size:${size}px`,
    }, String(s.count))));
  }

  // Everything, as it stands (no animation)
  function draw() {
    const g = geo();
    const strip = stripLayout(g);
    drawLine(g);
    drawStrip(g, strip);
    syncXs(g);
    const spacing = spacingFor(g, strip, tallestStack());
    placeXs(xPlaces(g, stateNow(), spacing));
    const allShown = items.length > 0 && items.every((it) => it.shown);
    drawCounts(g, allShown && !(revealed && ask === 'share'));
    for (const el of xEls.values()) el.classList.toggle('is-done', revealed && ask === 'share');
    if (reveal?.redraw) reveal.redraw(g, strip, spacing);
  }

  // ---------- The right column ----------

  function showQuestion() {
    const story = ctx.story()?.line;
    const n = items.length;
    if (ask === 'share') {
      question.replaceChildren(story
        ? `If we share all ${story.what} equally among the ${n} ${plural(n, story.thing, story.things)}, how much does each get?`
        : 'If we share it all equally, how much does each get?');
    } else if (ask === 'total') {
      question.replaceChildren(story ? `How much is there in all, in ${story.unit[1]}?` : 'How much is there in all?');
    } else {
      question.replaceChildren(story ? `How much more is the biggest ${story.thing} than the smallest?` : 'How much more is the biggest than the smallest?');
    }
  }

  function showCount() {
    const n = shownItems().length;
    answer.setLabel('X’s');
    answer.setValue(String(n));
    answer.setSub(plural(n, 'X on the line', 'X’s on the line'));
    answer.setOn(false);
  }

  function unitWords(f) {
    const story = ctx.story()?.line;
    if (!story) return '';
    return plural(valueOf(f) <= 1 ? 1 : 2, story.unit[0], story.unit[1]);
  }

  function clearWorking() {
    for (const r of rows) {
      r.setLabel('');
      r.setMath('');
      r.setShown(false);
    }
  }

  function showButtons() {
    const unplotted = items.some((it) => !it.shown);
    primary.textContent = unplotted ? 'Plot' : 'Reveal';
    primary.title = unplotted ? 'Plot (Space)' : 'Reveal (Space)';
    primary.disabled = !unplotted && (revealed || items.length === 0);
    undoBtn.disabled = items.length === 0;
  }

  // ---------- Changes ----------

  function stop() {
    if (current?.running) current.finish();
    current = null;
  }

  // Any change to the data undoes a reveal
  function unreveal() {
    stop();
    revealed = false;
    after = null;
    reveal = null;
    fxG.replaceChildren();
    clearWorking();
    showCount();
  }

  function changed() {
    unreveal();
    showQuestion();
    showButtons();
    draw();
  }

  // ---------- Type data ----------

  let typing = false;
  let tried = false; // after a try to use them, say what's wrong as they type
  function openTyping(on, { focus = false } = {}) {
    typing = on;
    tried = false;
    typePanel.classList.toggle('is-open', on);
    typeBtn.setAttribute('aria-pressed', String(on));
    if (on) {
      dataBox.value = items.length ? formatData(values()) : '';
      showNote();
      dataBox.focus();
      dataBox.select();
    } else if (focus) typeBtn.focus();
  }

  function showNote() {
    const got = parseData(dataBox.value);
    const wrong = Boolean(got.error) && tried;
    dataNote.classList.toggle('is-wrong', wrong);
    if (got.values) dataNote.textContent = `${got.values.length} ${plural(got.values.length, 'value', 'values')}`;
    else if (wrong) dataNote.textContent = got.error;
    else dataNote.textContent = 'Halves, quarters or eighths, with commas or spaces between';
    return got;
  }

  function useTyped() {
    tried = true;
    const got = showNote();
    if (got.error) {
      dataBox.focus();
      return;
    }
    stop();
    setData(got.values, { step: stepFor(got.values) });
    changed();
    openTyping(false, { focus: true });
  }

  dataBox.addEventListener('input', () => showNote());
  dataBox.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      useTyped();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      openTyping(false, { focus: true });
    }
  });

  function setMarks(m, { fromMenu = false } = {}) {
    marks = m;
    if (marksMenu && marksMenu.value !== String(m)) marksMenu.value = String(m);
    if (fromMenu) changed();
  }

  function randomData() {
    stop();
    if (typing) openTyping(false);
    const data = randomDataSet(difficulty);
    setData(data.values, { step: data.step });
    changed();
  }

  function addAt(value) {
    if (current?.running) stop();
    hold();
    seq += 1;
    items.push({ id: nextId++, value: simplify(value), shown: true, seq });
    sound.tick();
    changed();
  }

  function removeItem(id) {
    if (current?.running) stop();
    hold();
    items = items.filter((it) => it.id !== id);
    changed();
  }

  function undo() {
    if (!items.length) return;
    // The newest X: the last one that arrived, or the strip's last chip
    const shown = shownItems().sort((a, b) => b.seq - a.seq);
    removeItem((shown[0] ?? items.at(-1)).id);
  }

  function clearAll() {
    stop();
    if (typing) openTyping(false);
    hold();
    items = [];
    changed();
  }

  function setAsk(v) {
    ask = v;
    if (askMenu.value !== v) askMenu.value = v;
    changed();
  }

  function setHide(v) {
    hide = v;
    if (hideSeg.value !== v) hideSeg.set(v);
    if (revealed && !current?.running && reveal?.answer) {
      if (v === 'none') reveal.answer();
      else {
        answer.setValue(h('span', { class: 'n q' }, '?'));
        answer.setOn(false);
      }
    }
  }

  // ---------- Plot: the chips fly down and X's stack ----------

  function plot() {
    stop();
    const todo = items.filter((it) => !it.shown);
    if (!todo.length) return;
    const k = ctx.speed();
    const fly = 0.45 * k;
    const gap = Math.min(LINEPLOT.plotGap, (LINEPLOT.plotMax - 0.45) / todo.length) * k;
    const totalT = (todo.length - 1) * gap + fly + 0.2 * k;
    // Their places when all have landed
    for (const it of todo) it.seq = ++seq;
    const g0 = geo();
    const strip0 = stripLayout(g0);
    syncXs(g0);
    for (const it of todo) xEls.get(it.id).style.visibility = 'hidden';
    let last = -1;
    current = play(totalT, (t, done) => {
      const g = geo();
      const strip = stripLayout(g);
      const spacing = spacingFor(g, strip, tallestStack());
      const landed = new Set(todo.filter((_, i) => t >= i * gap + fly).map((it) => it.id));
      for (const it of todo) it.shown = landed.has(it.id);
      const places = xPlaces(g, new Map(items.filter((it) => it.shown || todo.includes(it)).map((it) => [it.id, { value: it.value, seq: it.seq }])), spacing);
      const scale = new Map();
      todo.forEach((it, i) => {
        const t0 = i * gap;
        const p = span(t, t0, t0 + fly);
        const chip = chipEls.get(it.id);
        const home = strip.pos.get(it.id) ?? strip0.pos.get(it.id);
        const to = places.get(it.id);
        if (chip && home && to) {
          const e = smooth(p);
          const x = lerp(home.x, to.x, e);
          const y = lerp(home.y, to.y, e);
          chip.setAttribute('transform', `translate(${x},${y}) scale(${lerp(1, 0.7, e)})`);
          chip.classList.toggle('is-used', p >= 1);
          chip.classList.toggle('is-flying', p > 0 && p < 1);
        }
        const el = xEls.get(it.id);
        el.style.visibility = landed.has(it.id) ? '' : 'hidden';
        el.classList.toggle('is-new', landed.has(it.id) && i === todo.filter((x) => landed.has(x.id)).length - 1 && !done);
        scale.set(it.id, landed.has(it.id) ? Math.max(0.01, settle(span(t, t0 + fly, t0 + fly + 0.22 * k))) : 1);
        if (passed(last, t, t0 + fly)) sound.tick();
      });
      placeXs(places, { scale });
      const n = shownItems().length;
      answer.setValue(String(n));
      answer.setSub(plural(n, 'X on the line', 'X’s on the line'));
      last = t;
      if (done) {
        for (const it of todo) it.shown = true;
        for (const el of chipEls.values()) el.classList.remove('is-flying');
        for (const el of xEls.values()) el.classList.remove('is-new');
        showButtons();
        draw();
      }
    });
    showButtons();
  }

  // ---------- Reveal ----------

  function runReveal() {
    if (revealed || items.length === 0 || items.some((it) => !it.shown)) return;
    stop();
    revealed = true;
    showButtons();
    clearWorking();
    if (ask === 'share') revealShare();
    else if (ask === 'total') revealTotal();
    else revealSpread();
  }

  const fr = (f) => fraction(f);
  const masked = () => hide === 'answer';
  function fillCard(label, f, sub) {
    reveal.answer = () => {
      answer.setLabel(label);
      answer.setValue(fr(f));
      answer.setSub(sub);
      answer.setOn(true);
    };
    if (masked()) {
      answer.setLabel(label);
      answer.setValue(h('span', { class: 'n q' }, '?'));
      answer.setSub(sub);
      answer.setOn(false);
    } else {
      reveal.answer();
    }
    sound.chime();
  }

  // Share it out: count the total, even out pair by pair, then each one's share
  function revealShare() {
    const vals = shownItems().map((it) => it.value);
    const its = shownItems();
    const st = step();
    const tot = total(vals, st);
    const each = fairShare(vals);
    const moves = shareMoves(vals);
    const k = ctx.speed();
    const intro = 0.7 * k;
    const per = moves.length ? Math.min(1.1, (LINEPLOT.shareMax - 1.6) / moves.length) * k : 0;
    const outro = 0.6 * k;
    const totalT = intro + moves.length * per + outro;
    // The X's values and arrival order before and after each move
    const states = [new Map(its.map((it) => [it.id, { value: it.value, seq: it.seq }]))];
    let s = seq;
    for (const m of moves) {
      const prev = states.at(-1);
      const next = new Map([...prev].map(([id, v]) => [id, { ...v }]));
      const from = its[m.from].id;
      const to = its[m.to].id;
      next.set(from, { value: m.fromValue, seq: ++s });
      next.set(to, { value: m.toValue, seq: ++s });
      states.push(next);
    }
    const gift = S('g', { class: 'lp-gift' });
    const giftRect = S('rect', { rx: 10 * stage.u });
    gift.append(giftRect);
    gift.style.opacity = '0';
    fxG.replaceChildren(gift);
    let giftFor = -1;
    let giftText = null;
    const totalWords = `${tot % 1 === 0 ? tot : tot.toFixed(2)} ${stepWord(st, tot)}`;
    let last = -1;
    let stopSlide = null;
    reveal = { kind: 'share' };
    rows[0].setLabel('Total');
    rows[0].setMath(totalWords);
    rows[1].setLabel('Share');
    const shareMath = Number.isInteger(tot / vals.length)
      ? `${tot} ÷ ${vals.length} = ${tot / vals.length} ${stepWord(st, tot / vals.length)}`
      : [`${tot} ${stepWord(st, tot)} ÷ ${vals.length} = `, fr(each)];
    rows[1].setMath(shareMath);
    current = play(totalT, (t, done) => {
      const g = geo();
      const strip = stripLayout(g);
      const spacing = spacingFor(g, strip, tallestStack());
      rows[0].setShown(t >= 0.1 * k);
      const mi = moves.length ? Math.min(moves.length - 1, Math.max(0, Math.floor((t - intro) / per))) : -1;
      let places;
      if (t < intro || !moves.length) {
        places = xPlaces(g, states[t < intro ? 0 : states.length - 1], spacing);
      } else {
        const local = Math.min(1, (t - intro - mi * per) / (per * 0.85));
        const e = smooth(Math.max(0, local));
        const a = xPlaces(g, states[mi], spacing);
        const b = xPlaces(g, states[mi + 1], spacing);
        const m = moves[mi];
        const movers = new Set([its[m.from].id, its[m.to].id]);
        places = new Map();
        for (const [id, pa] of a) {
          const pb = b.get(id);
          const lift = movers.has(id) ? Math.sin(Math.PI * e) * 46 * g.u * Math.max(0.5, g.xs) : 0;
          places.set(id, { x: lerp(pa.x, pb.x, e), y: lerp(pa.y, pb.y, e) - lift, s: pa.s });
        }
        for (const el of xEls.values()) el.classList.remove('is-moving');
        if (local < 1) for (const id of movers) xEls.get(id)?.classList.add('is-moving');
        // The gift chip travels from the giver to the taker
        const pf = a.get(its[m.from].id);
        const pt = a.get(its[m.to].id);
        if (giftFor !== mi) {
          giftFor = mi;
          giftText?.remove();
          const f = fracSvg(m.amount, 24 * g.u, { sign: '+' });
          giftText = f.g;
          gift.append(giftText);
          giftRect.setAttribute('x', -f.w / 2 - 10 * g.u);
          giftRect.setAttribute('y', -24 * g.u);
          giftRect.setAttribute('width', f.w + 20 * g.u);
          giftRect.setAttribute('height', 40 * g.u);
          giftText.setAttribute('transform', `translate(0,${8 * g.u})`);
          stopSlide?.();
          stopSlide = sound.slide(per * 850, pt.x > pf.x);
        }
        const gx = lerp(pf.x, pt.x, e);
        const gy = Math.min(pf.y, pt.y) - 70 * g.u - Math.sin(Math.PI * e) * 30 * g.u;
        gift.setAttribute('transform', `translate(${gx},${gy})`);
        gift.style.opacity = String(local >= 1 ? 0 : Math.min(1, local * 6, (1 - local) * 6));
      }
      if (t >= intro + moves.length * per) {
        gift.style.opacity = '0';
        for (const el of xEls.values()) el.classList.remove('is-moving');
      }
      placeXs(places);
      if (passed(last, t, intro + moves.length * per)) {
        rows[1].setShown(true);
        for (const el of xEls.values()) el.classList.add('is-done');
        after = new Map([...states.at(-1)].map(([id, v]) => [id, v.value]));
        fillCard('Each', each, unitWords(each) ? `${unitWords(each)} in each ${ctx.story().line.thing}` : `each of ${vals.length}`);
      }
      last = t;
      if (done) {
        stopSlide?.();
        gift.remove();
        after = new Map([...states.at(-1)].map(([id, v]) => [id, v.value]));
        for (const [id, v] of states.at(-1)) {
          const it = items.find((x) => x.id === id);
          if (it) it.seq = v.seq;
        }
        seq = s;
        draw();
      }
    });
  }

  // Total: "3 × 3/4" beside each stack, then the stacks add up
  function revealTotal() {
    const vals = shownItems().map((it) => it.value);
    const st = step();
    const tot = total(vals, st);
    const all = sum(vals);
    const groups = stacks(vals);
    const k = ctx.speed();
    const gap = Math.min(0.5, 3 / groups.length) * k;
    const totalT = groups.length * gap + 0.6 * k;
    reveal = {
      kind: 'total',
      redraw(g, strip, spacing) {
        const tops = xPlaces(g, stateNow(), spacing);
        const stackTops = groups.map((grp) => tops.get(shownItems().filter((it) => same(it.value, grp.value)).at(-1)?.id)).filter(Boolean);
        // Left to right, each label sits centered over its stack, clear of
        // every stack under it and of the labels already placed
        const placed = [];
        const ls = Math.max(0.76, g.xs); // the labels shrink a little with the X's (their small digits stay 14px)
        const rowH = 46 * g.u * ls;
        const half = 20 * g.u * g.xs; // half an X
        fxG.replaceChildren(...groups.map((grp, i) => {
          const id = shownItems().filter((it) => same(it.value, grp.value)).at(-1)?.id;
          const top = tops.get(id);
          const label = S('g', { class: 'lp-times' });
          const size = 28 * g.u * ls;
          const f = fracSvg(grp.value, size);
          const words = `${grp.count} ×`;
          const text = S('text', { x: 0, y: 0, 'text-anchor': 'end', style: `font-size:${size}px` }, words);
          f.g.setAttribute('transform', `translate(${8 * g.u * ls + f.w / 2},0)`);
          label.append(text, f.g);
          const textW = words.length * size * 0.6;
          const w = textW + 8 * g.u * ls + f.w;
          const cx = top?.x ?? 0;
          const x0 = cx - w / 2;
          const x1 = cx + w / 2;
          const under = stackTops.filter((t) => t.x + half > x0 && t.x - half < x1);
          let y = Math.min(top?.y ?? 0, ...under.map((t) => t.y)) - (14 + 20 * g.xs) * g.u;
          // (a whole row apart counts as clear, whatever the rounding)
          for (let tries = 0; tries <= placed.length; tries++) {
            const other = placed.find((p) => p.x0 < x1 + 10 * g.u && x0 - 10 * g.u < p.x1 && Math.abs(p.y - y) < rowH - 0.5);
            if (!other) break;
            y = other.y - rowH;
          }
          placed.push({ x0, x1, y });
          // The words end where the fraction starts: x0 + textW
          label.setAttribute('transform', `translate(${x0 + textW},${y})`);
          label.style.opacity = reveal.shown > i ? '1' : '0';
          label.style.transition = 'opacity 250ms';
          return label;
        }));
      },
      shown: 0,
    };
    rows[0].setLabel('In all');
    const inSteps = `${tot} ${stepWord(st, tot)} = `;
    rows[0].setMath(inSteps, fr(all));
    let last = -1;
    current = play(totalT, (t) => {
      const n = Math.min(groups.length, Math.floor(t / gap) + 1);
      if (n !== reveal.shown) {
        reveal.shown = n;
        draw();
        sound.click(true);
      }
      if (passed(last, t, groups.length * gap)) {
        rows[0].setShown(true);
        fillCard('In all', all, unitWords(all) || `${tot} ${stepWord(st, tot)}`);
      }
      last = t;
    });
  }

  // Most minus least: a bracket from the smallest X to the biggest, counting steps
  function revealSpread() {
    const vals = shownItems().map((it) => it.value);
    const st = step();
    const sorted = [...vals].sort(compare);
    const least = sorted[0];
    const most = sorted.at(-1);
    const diff = spread(vals);
    const steps = toSteps(diff, st);
    const k = ctx.speed();
    const per = Math.min(0.3, 3 / Math.max(1, steps)) * k;
    const totalT = steps * per + 0.6 * k;
    const bracket = S('path', { class: 'lp-bracket' });
    const num = S('text', { class: 'lp-bracket-num' });
    fxG.replaceChildren(bracket, num);
    reveal = {
      kind: 'spread',
      p: 0,
      redraw(g, strip, spacing) {
        const tops = xPlaces(g, stateNow(), spacing);
        const topY = Math.min(...[...tops.values()].map((p) => p.y)) - (12 + 28 * g.xs) * g.u;
        const x0 = g.X(valueOf(least));
        const x1 = lerp(x0, g.X(valueOf(most)), reveal.p);
        bracket.setAttribute('d', `M${x0},${topY + 14 * g.u}V${topY}H${x1}V${topY + 14 * g.u}`);
        num.setAttribute('x', (x0 + x1) / 2);
        num.setAttribute('y', topY - 12 * g.u);
        num.style.fontSize = `${26 * g.u}px`;
        const counted = Math.round(reveal.p * steps);
        num.textContent = reveal.p >= 1 ? `${steps} ${stepWord(st, steps)}` : String(counted);
      },
    };
    rows[0].setLabel('Most');
    rows[0].setMath(fr(most));
    rows[1].setLabel('Least');
    rows[1].setMath(fr(least));
    rows[2].setLabel('Most minus least');
    rows[2].setMath(fr(most), ` ${MINUS} `, fr(least), ' = ', fr(diff));
    let last = -1;
    current = play(totalT, (t) => {
      const n = Math.min(steps, Math.floor(t / per));
      reveal.p = steps ? n / steps : 1;
      rows[0].setShown(t >= 0);
      rows[1].setShown(t >= 0.2 * k);
      for (let i = 1; i <= steps; i++) if (passed(last, t, i * per)) sound.click(true);
      draw();
      if (passed(last, t, steps * per + 0.3 * k)) {
        rows[2].setShown(true);
        fillCard('Most minus least', diff, `${steps} ${stepWord(st, steps)}`);
      }
      last = t;
    });
  }

  function main() {
    if (items.some((it) => !it.shown)) plot();
    else runReveal();
  }

  // ---------- Start ----------

  stage.onResize(() => {
    if (ctx.name === document.body.dataset.mode) draw();
  });
  showQuestion();
  showCount();
  showButtons();

  return {
    axes: () => gridAxes('10'),
    enter() {
      ctx.syncStage(false);
      draw();
    },
    leave() {
      stop();
    },
    onFont() {
      draw();
    },
    onStory() {
      showQuestion();
      draw();
    },
    keys: {
      ' ': () => main(),
      r: () => randomData(),
      z: () => undo(),
      h: () => setHide(nextOf(['none', 'answer'], hide)),
    },
  };
}
