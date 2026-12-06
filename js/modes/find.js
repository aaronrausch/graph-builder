// Find: the class finds every point that fits a rule, and the Found shelf
// keeps score. Check a point with the x and y controls (Space), or click
// the crossing a student names.

import { GRID_NAMES } from '../config.js';
import { h, stepper, numberRow, button, row, group, field, select, pair, tokens, ICONS, flip } from '../ui.js';
import {
  FIND_RULES, FIND_RULE_NAMES, findPoints, checkPoint, onALine, randomFindRule, gridAxes, samePoint, onGrid, roman, formatNumber,
} from '../math.js';
import { drop } from '../walk.js';
import * as sound from '../sound.js';
import { gridMenu, xyControls, hideControl, nextOf } from './shared.js';

const RULE_LABELS = {
  sum: 'x + y = n',
  more: 'y is n more than x',
  times: 'y is n times x',
  product: 'x × y = n',
  xis: 'x is n',
  yis: 'y is n',
  match: 'x and y match',
  quadrant: 'In a quadrant',
  reflect: 'Flips of a point',
};

// The numbers each rule can use on these axes: [low, high, step]
function ranges(rule, axes) {
  const { min, max, line } = axes.x;
  switch (rule) {
    case 'sum': return [[2 * min, 2 * max, line]];
    case 'more': return [[min < 0 ? -max : 0, max, line]];
    case 'times': return [[1, 10, 1]];
    case 'product': return [[line * line, max * max, line * line]];
    case 'xis':
    case 'yis': return [[min, max, line]];
    case 'quadrant': return [[1, 4, 1], [line, max, line]];
    case 'reflect': return [[line, max, line], [line, max, line]];
    default: return [];
  }
}

const DEFAULT_N = { sum: 7, more: 2, times: 2, product: 12, xis: 4, yis: 4, quadrant: [2, 3], reflect: [3, 5] };

export function createFindMode(ctx) {
  const { stage, layer, controls, out, params } = ctx;
  let rule = 'sum';
  let n = 7;
  let found = [];        // points found, in order
  let shownRest = false;
  let lineOn = false;
  let hide = 'none';     // 'none' or 'count'
  let current = null;

  if (GRID_NAMES.includes(params.get('grid'))) ctx.setGrid(params.get('grid'));
  if (ctx.worst) {
    ctx.setGrid('100');
    rule = 'xis';
    n = ctx.quadrants() === 4 ? -100 : 100;
  }

  const axes = () => gridAxes(ctx.grid(), ctx.quadrants());
  const answers = () => findPoints(rule, n, axes());

  // ---------- Left column ----------

  const ruleMenu = select(ruleOptions(), rule, (v) => setRule(v), { label: 'Rule' });
  const nOne = stepper({ name: 'n', value: 7, onChange: () => readN() });
  const nTwo = stepper({ name: 'n', value: 3, onChange: () => readN() });
  const rowOne = numberRow('n', nOne);
  const rowTwo = numberRow('n', nTwo);
  const grid = gridMenu(ctx.grid(), ctx.quadrants(), (size) => {
    ctx.setGrid(size);
    fitN();
    startOver();
    ctx.syncStage(true);
    xy.setAxes(axes());
  });
  const xy = xyControls({ x: 2, y: 5, onChange: () => showPreview() });
  const lineBtn = button('Line', () => toggleLine(), { title: 'Line through the points (L)', pressed: false });
  const restBtn = button('Show the rest', () => showRest());
  const hideCtl = hideControl([['none', 'Nothing'], ['count', 'How many']], hide, (v) => setHide(v));

  controls.append(
    group(field('Rule', ruleMenu), rowOne, rowTwo),
    field('Grid', grid),
    group(
      xy.el,
      button('Check', () => check(), { primary: true, title: 'Check (Space)' }),
    ),
    group(
      row(button('New rule', () => newRule(), { title: 'New rule (R)' }), button('Start over', () => startOver())),
      row(restBtn, lineBtn),
    ),
    hideCtl.el,
  );

  function ruleOptions() {
    return FIND_RULE_NAMES.filter((r) => ctx.quadrants() === 4 || !FIND_RULES[r].four).map((r) => [r, RULE_LABELS[r]]);
  }

  // The n controls: one number, two (a quadrant and how far, or a point), or none
  function fitN() {
    const r = ranges(rule, axes());
    rowOne.hidden = r.length < 1;
    rowTwo.hidden = r.length < 2;
    const labels = { quadrant: ['Quadrant', 'Up to'], reflect: ['x', 'y'] }[rule] ?? ['n'];
    rowOne.firstChild.textContent = labels[0];
    rowTwo.firstChild.textContent = labels[1] ?? '';
    rowOne.firstChild.className = `num-label${rule === 'reflect' ? ' dot x' : ''}`;
    rowTwo.firstChild.className = `num-label${rule === 'reflect' ? ' dot y' : ''}`;
    const values = Array.isArray(n) ? n : [n];
    if (r[0]) {
      nOne.setRange(...r[0]);
      nOne.set(values[0] ?? r[0][0]);
    }
    if (r[1]) {
      nTwo.setRange(...r[1]);
      nTwo.set(values[1] ?? r[1][0]);
    }
    readN(false);
  }

  function readN(restart = true) {
    const r = ranges(rule, axes());
    n = r.length === 0 ? null : r.length === 1 ? nOne.value : [nOne.value, nTwo.value];
    if (restart) startOver();
  }

  // ---------- Right column ----------

  const question = h('p', { class: 'prompt' });
  const progress = h('p', { class: 'progress' });
  const calloutIcon = h('span', { class: 'callout-icon' });
  const calloutText = h('p', { class: 'callout-text' });
  const callout = h('div', { class: 'callout is-empty', role: 'status' }, calloutIcon, calloutText);
  const shelf = h('div', { class: 'shelf', 'aria-label': 'Found' });
  out.append(question, progress, callout, shelf);

  const pill = (v) => h('span', { class: 'pill' }, v);
  function showQuestion() {
    const x = () => h('span', { class: 'n x' }, 'x');
    const y = () => h('span', { class: 'n y' }, 'y');
    const f = (v) => formatNumber(v);
    const lead = 'Find every point where ';
    let parts;
    switch (rule) {
      case 'sum': parts = [lead, x(), ' + ', y(), ' = ', pill(f(n)), '.']; break;
      case 'more': parts = n < 0 ? [lead, y(), ' is ', pill(f(-n)), ' less than ', x(), '.'] : [lead, y(), ' is ', pill(f(n)), ' more than ', x(), '.']; break;
      case 'times': parts = [lead, y(), ' is ', pill(f(n)), ' times ', x(), '.']; break;
      case 'product': parts = [lead, x(), ' × ', y(), ' = ', pill(f(n)), '.']; break;
      case 'xis': parts = [lead, x(), ' is ', pill(f(n)), '.']; break;
      case 'yis': parts = [lead, y(), ' is ', pill(f(n)), '.']; break;
      case 'match': parts = [lead, x(), ' and ', y(), ' match.']; break;
      case 'quadrant': parts = ['Find every point in quadrant ', pill(roman(n[0])), ' that is ', pill(f(n[1])), ' or less from each axis.']; break;
      case 'reflect': parts = ['Find ', pair(n[0], n[1]), ' and every flip of it over an axis.']; break;
      default: parts = [];
    }
    question.replaceChildren(...parts);
  }

  function showProgress() {
    const total = answers().length;
    progress.replaceChildren(
      h('span', { class: 'n' }, formatNumber(found.length)), ' of ',
      h('span', { class: 'n' }, hide === 'count' && found.length < total ? '?' : formatNumber(total)), ' found');
    ctx.fit();
  }

  function say(kind, ...parts) {
    callout.className = `callout ${kind}`;
    calloutIcon.innerHTML = { right: ICONS.check, wrong: ICONS.cross, already: ICONS.dash }[kind] ?? '';
    calloutText.replaceChildren(...parts);
    ctx.fit();
  }
  function quiet() {
    callout.className = 'callout is-empty';
    calloutText.replaceChildren();
  }

  // ---------- The shelf ----------

  function addChip(p, { missing = false } = {}) {
    const chip = h('button', { class: `shelf-item${missing ? ' is-missing' : ''} is-arriving`, title: 'Show this point' }, pair(p[0], p[1]));
    chip.point = p;
    chip.addEventListener('click', () => {
      const pt = layer.find(p);
      if (pt) layer.pulse(pt);
      pulseChip(chip);
    });
    flip(shelf, () => shelf.append(chip));
    requestAnimationFrame(() => requestAnimationFrame(() => chip.classList.remove('is-arriving')));
    shelf.scrollTo({ top: shelf.scrollHeight });
    return chip;
  }
  function pulseChip(chip) {
    chip.classList.remove('is-pulse');
    void chip.offsetWidth;
    chip.classList.add('is-pulse');
    chip.scrollIntoView({ block: 'nearest' });
  }
  const chipFor = (p) => [...shelf.children].find((c) => samePoint(c.point, p));

  // ---------- Checking a point ----------

  const preview = layer.ring('preview');
  const wrongRing = layer.ring('wrong');

  function showPreview() {
    const p = xy.value;
    preview.set(onGrid(p, stage.axes) && !layer.find(p) && !samePoint(wrongRing.at, p) ? p : null);
  }

  function stop() {
    if (current?.running) current.finish();
    current = null;
  }

  function check(p = xy.value) {
    stop();
    wrongRing.set(null);
    const result = checkPoint(rule, n, p);
    const head = [pair(p[0], p[1]), ': '];
    if (result.ok && found.some((q) => samePoint(q, p))) {
      say('already', 'Already found: ', pair(p[0], p[1]));
      const pt = layer.find(p);
      if (pt) layer.pulse(pt);
      const chip = chipFor(p);
      if (chip) pulseChip(chip);
      sound.click(false);
      showPreview();
      return;
    }
    if (result.ok) {
      found.push(p);
      say('right', ...head, ...tokens(result.work));
      sound.chime();
      // A missing point shown by Show the rest becomes a found one
      const old = layer.find(p);
      if (old) layer.remove(old, { fade: false });
      chipFor(p)?.remove();
      current = drop(stage, layer, p, {
        from: { x: xy.sx.input, y: xy.sy.input },
        speed: ctx.speed(),
        fadeGuides: ctx.fadeGuides(),
        onLand: () => {
          addChip(p);
          showProgress();
          if (found.length === answers().length) allFound();
        },
      });
      showProgress();
      return;
    }
    const not = result.not == null ? [] : [h('span', { class: 'not' }, ', not ', ...tokens(result.not))];
    say('wrong', ...head, ...tokens(result.work), ...not);
    wrongRing.set(p, 'wrong');
    preview.set(null);
    sound.low();
  }

  function allFound() {
    if (onALine(found)) {
      lineOn = true;
      showLine();
    }
    sound.chime();
  }

  function showLine() {
    const pts = [...found].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    layer.setLine(lineOn && pts.length >= 2 && onALine(pts) ? pts : null);
    lineBtn.setAttribute('aria-pressed', String(lineOn));
  }
  function toggleLine() {
    lineOn = !lineOn;
    showLine();
  }

  // Show the rest: the points not found yet, in outline, on the grid and shelf
  function showRest() {
    stop();
    if (shownRest) return;
    shownRest = true;
    for (const p of answers()) {
      if (found.some((q) => samePoint(q, p))) continue;
      layer.add(p, { kind: 'outline', newest: false });
      addChip(p, { missing: true });
    }
    restBtn.disabled = true;
  }

  function startOver() {
    stop();
    found = [];
    shownRest = false;
    restBtn.disabled = false;
    lineOn = false;
    layer.clear();
    layer.setLine(null);
    wrongRing.set(null);
    shelf.replaceChildren();
    quiet();
    showQuestion();
    showProgress();
    showLine();
    showPreview();
  }

  function setRule(v) {
    rule = v;
    if (ruleMenu.value !== v) ruleMenu.value = v;
    n = DEFAULT_N[rule] ?? null;
    fitN();
    startOver();
  }

  function newRule() {
    const next = randomFindRule(axes(), { quadrants: ctx.quadrants(), avoid: { rule, n } });
    rule = next.rule;
    ruleMenu.value = rule;
    n = next.n;
    fitN();
    startOver();
  }

  function setHide(v) {
    hide = v;
    if (hideCtl.seg.value !== v) hideCtl.seg.set(v);
    showProgress();
  }

  stage.onResize(() => showPreview());
  xy.setAxes(axes());
  fitN();
  startOver();

  return {
    axes,
    enter() {
      ctx.syncStage(true);
      xy.setAxes(axes());
      showPreview();
      stage.setPicker({
        hover: (p) => preview.set(p && !layer.find(p) ? p : null),
        pick: (p) => {
          xy.set(p);
          check(p);
        },
      });
    },
    leave() {
      stop();
    },
    onQuadrants() {
      grid.setQuadrants(ctx.quadrants());
      ruleMenu.setOptions(ruleOptions(), FIND_RULES[rule].four && ctx.quadrants() !== 4 ? 'sum' : rule);
      if (ruleMenu.value !== rule) {
        rule = ruleMenu.value;
        n = DEFAULT_N[rule];
      }
      xy.setAxes(axes());
      fitN();
      startOver();
      if (ctx.name === document.body.dataset.mode) ctx.syncStage(true);
    },
    keys: {
      ' ': () => check(),
      r: () => newRule(),
      l: () => toggleLine(),
      h: () => setHide(nextOf(['none', 'count'], hide)),
      arrow: (dx, dy) => {
        if (xy.nudge(dx, dy)) showPreview();
      },
    },
  };
}
