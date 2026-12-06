// Patterns (5.OA.B.3): two rules fill a table side by side, each pair drops
// onto the grid as a point, and Reveal shows how the patterns are related.

import { DEFAULTS, PATTERN_LIMITS, DROP } from '../config.js';
import { h, stepper, numberRow, button, row, group, field, select, segmented, card, pair, num, prompt } from '../ui.js';
import { patternTerms, pairsFrom, relationship, randomRules, sameAxes, fitAxis, formatNumber } from '../math.js';
import { play, passed } from '../anim.js';
import { drop } from '../walk.js';
import * as sound from '../sound.js';
import { hideControl, nextOf } from './shared.js';

const SIGN = { times: '×', divide: '÷', plus: '+' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function createPatternsMode(ctx) {
  const { stage, layer, controls, out, settings } = ctx;
  let rules = structuredClone(DEFAULTS.rules);
  let count = DEFAULTS.terms;
  if (ctx.worst) {
    rules = { a: { start: 20, add: 20 }, b: { start: 20, add: 20 } };
    count = PATTERN_LIMITS.terms[1];
  }
  let shownRows = 0;     // rows in the table so far
  let revealed = false;
  let lineOn = false;
  let hide = 'none';     // Hide: 'none' or 'b'
  let randomKind = 'any';
  let current = null;    // the animation running now
  let runId = 0;         // a new run (Fill) stops the last one
  let ownRules = null;   // the teacher's rules, kept while a story is on

  const terms = () => ({ a: patternTerms(rules.a.start, rules.a.add, count), b: patternTerms(rules.b.start, rules.b.add, count) });
  const pairs = () => {
    const t = terms();
    return pairsFrom(t.a, t.b);
  };
  const bHidden = () => hide === 'b' && !revealed;
  const lim = PATTERN_LIMITS;

  // ---------- Left column ----------

  const startA = stepper({ name: 'Pattern A start', value: rules.a.start, min: lim.start[0], max: lim.start[1], onChange: (v) => setRule('a', 'start', v) });
  const addA = stepper({ name: 'Pattern A add', value: rules.a.add, min: lim.add[0], max: lim.add[1], onChange: (v) => setRule('a', 'add', v) });
  const startB = stepper({ name: 'Pattern B start', value: rules.b.start, min: lim.start[0], max: lim.start[1], onChange: (v) => setRule('b', 'start', v) });
  const addB = stepper({ name: 'Pattern B add', value: rules.b.add, min: lim.add[0], max: lim.add[1], onChange: (v) => setRule('b', 'add', v) });
  const termsCtl = stepper({ name: 'Terms', value: count, min: lim.terms[0], max: lim.terms[1], onChange: (v) => { count = v; reset(); } });

  const headA = h('span', { class: 'rule-name' }, 'Pattern A');
  const headB = h('span', { class: 'rule-name' }, 'Pattern B');
  const kindMenu = select([['times', 'Times'], ['plus', 'Plus'], ['any', 'Any']], randomKind, (v) => { randomKind = v; }, { label: 'Kind of random rules' });
  const primary = button('Next', () => main(), { primary: true, title: 'Next (Space)' });
  const fillBtn = button('Fill', () => fill(), { title: 'Fill the table' });
  const lineBtn = button('Line', () => toggleLine(), { title: 'Line through the points (L)', pressed: false });
  const scaleSeg = segmented([['same', 'Same'], ['fit', 'Fit']], settings.patternsScale ?? 'same', (v) => {
    settings.patternsScale = v;
    ctx.save();
    fitAxes();
  }, { label: 'Scale' });
  const scaleField = field('Scale', scaleSeg);
  const hideCtl = hideControl([['none', 'Nothing'], ['b', 'Rule B']], hide, (v) => setHide(v));

  controls.append(
    group(
      h('div', { class: 'rule-head x' }, h('span', { class: 'letter' }, 'A'), headA),
      numberRow('Start', startA),
      numberRow('Add', addA),
    ),
    group(
      h('div', { class: 'rule-head y' }, h('span', { class: 'letter' }, 'B'), headB),
      numberRow('Start', startB),
      numberRow('Add', addB),
    ),
    numberRow('Terms', termsCtl),
    group(
      h('div', { class: 'row' }, button('Random rules', () => randomize(), { title: 'Random rules (R)' }), kindMenu),
      primary,
      row(fillBtn, lineBtn),
      button('Start over', () => reset()),
    ),
    scaleField,
    hideCtl.el,
  );

  // ---------- Right column ----------

  const question = prompt();
  const thA = h('div', { class: 'th x' }, h('span', { class: 'letter' }, 'A'), h('span', { class: 'rule' }));
  const thB = h('div', { class: 'th y' }, h('span', { class: 'letter' }, 'B'), h('span', { class: 'rule' }));
  const table = h('div', { class: 'ptable', role: 'table', 'aria-label': 'Patterns A and B' },
    thA, h('div', { class: 'th' }), thB, h('div', { class: 'th' }, h('span', { class: 'letter' }), h('span', { class: 'rule' }, 'Pairs', h('br'), '\u00a0')));
  const thPairs = table.children[3];
  let rowEls = [];
  const answer = card({ label: 'Relationship' });
  out.append(question, table, answer);

  function buildRows() {
    for (const r of rowEls) r.cells.forEach((c) => c.remove());
    const t = terms();
    rowEls = t.a.map((a, i) => {
      const b = t.b[i];
      const chip = h('span', { class: 'rchip' });
      const cells = [
        h('div', { class: 'td a is-empty', role: 'cell' }, h('span', {}, formatNumber(a))),
        h('div', { class: 'td mid', role: 'cell' }, chip),
        h('div', { class: 'td b is-empty', role: 'cell' }, h('span', {}, formatNumber(b))),
        h('div', { class: 'td pair-cell is-empty', role: 'cell' }, pair(a, b)),
      ];
      table.append(...cells);
      return { cells, chip, a, b };
    });
    table.classList.toggle('is-compact', count > 7);
    table.style.setProperty('--rows', count);
  }

  function showRow(i, on) {
    const r = rowEls[i];
    if (!r) return;
    for (const c of [r.cells[0], r.cells[2], r.cells[3]]) c.classList.toggle('is-empty', !on);
  }
  function markNewRow(i) {
    rowEls.forEach((r, j) => r.cells.forEach((c) => c.classList.toggle('is-new', j === i)));
  }

  function headings() {
    const story = ctx.story();
    const nameA = story?.x ? cap(story.x.short ?? 'A') : 'Pattern A';
    const nameB = story?.x ? cap(story.y.short ?? 'B') : 'Pattern B';
    headA.textContent = nameA;
    headB.textContent = nameB;
    thA.children[0].textContent = story?.x ? nameA : 'A';
    thB.children[0].textContent = story?.x ? nameB : 'B';
    // A story's pairs are (x, y), colored like the axes: hours are x
    const [px, py] = story?.x ? ['x', 'y'] : ['A', 'B'];
    thPairs.children[0].replaceChildren(h('span', { class: 'n x' }, px), ', ', h('span', { class: 'n y' }, py));
    // "Start 0" over "add 3": two short lines fit the narrow columns
    thA.children[1].replaceChildren(`Start ${formatNumber(rules.a.start)}`, h('br'), `add ${formatNumber(rules.a.add)}`);
    thB.children[1].replaceChildren(`Start ${formatNumber(rules.b.start)}`, h('br'), 'add ', bHidden() ? h('span', { class: 'n q' }, '?') : formatNumber(rules.b.add));
    addB.setHidden(bHidden());
    if (story?.x) {
      question.replaceChildren('How do ', h('span', { class: 'y-text' }, story.y.short), ' compare to ', h('span', { class: 'x-text' }, story.x.short), '?');
    } else {
      question.replaceChildren('How does ', h('span', { class: 'y-text' }, 'B'), ' compare to ', h('span', { class: 'x-text' }, 'A'), '?');
    }
  }

  function showButtons() {
    const full = shownRows >= count;
    primary.textContent = full ? 'Reveal' : 'Next';
    primary.title = full ? 'Reveal (Space)' : 'Next (Space)';
    primary.disabled = full && revealed;
    fillBtn.disabled = full;
    lineBtn.setAttribute('aria-pressed', String(lineOn));
  }

  // ---------- The grid ----------

  function axes() {
    const t = terms();
    const maxA = Math.max(...t.a);
    const maxB = Math.max(...t.b);
    const fit = Boolean(ctx.story()) || scaleSeg.value === 'fit';
    if (fit) return { x: fitAxis(maxA, rules.a.add), y: fitAxis(maxB, rules.b.add) };
    return sameAxes(maxA, maxB);
  }
  function fitAxes(animate = true) {
    ctx.syncStage(animate);
    const story = Boolean(ctx.story());
    scaleField.classList.toggle('is-off', story);
  }

  function showLine() {
    const list = pairs().slice(0, shownRows);
    layer.setLine(lineOn && list.length >= 2 ? list : null);
  }

  // ---------- Actions ----------

  function stop() {
    runId++;
    if (current?.running) current.finish();
    current = null;
  }

  function reset({ animate = true } = {}) {
    stop();
    shownRows = 0;
    revealed = false;
    layer.clear({ fade: animate });
    layer.setSteps(null);
    lineOn = false;
    layer.setLine(null);
    buildRows();
    answer.setValue('?');
    answer.setSub('');
    answer.setOn(false);
    headings();
    showButtons();
    fitAxes(animate);
  }

  function setRule(which, part, v) {
    rules[which][part] = v;
    reset();
  }

  function setControls() {
    startA.set(rules.a.start);
    addA.set(rules.a.add);
    startB.set(rules.b.start);
    addB.set(rules.b.add);
    termsCtl.set(count);
  }

  // One row: the terms appear, and the pair drops onto the grid from them
  function nextRow({ scale = 1 } = {}) {
    if (shownRows >= count) return null;
    const i = shownRows++;
    const r = rowEls[i];
    showRow(i, true);
    markNewRow(i);
    showButtons();
    const handle = drop(stage, layer, [r.a, r.b], {
      from: { x: r.cells[0].firstChild, y: r.cells[2].firstChild },
      speed: ctx.speed(),
      scale,
      fadeGuides: ctx.fadeGuides(),
      onLand: () => showLine(),
    });
    current = handle;
    return handle;
  }

  function next() {
    stop();
    nextRow();
  }

  // The rest of the rows, one after another, in about 8 s at most
  async function fill() {
    stop();
    const id = runId;
    const left = count - shownRows;
    if (left <= 0) return;
    const each = DROP.fly + DROP.guide + DROP.land;
    const scale = Math.min(1, Math.max(0.3, (DROP.fillMax / left - DROP.fillGap) / each));
    while (shownRows < count && id === runId) {
      const handle = nextRow({ scale });
      if (!handle || !(await handle.done) || id !== runId) return;
      if (shownRows >= count) break;
      const gap = play(DROP.fillGap * ctx.speed() * scale, () => {});
      current = gap;
      if (!(await gap.done) || id !== runId) return;
    }
  }

  // Reveal: chips between A and B, steps on the grid, the line, then the card
  function reveal() {
    if (shownRows < count || revealed) return;
    stop();
    revealed = true;
    headings();
    showButtons();
    const t = terms();
    const rel = relationship(t.a, t.b);
    const story = ctx.story();
    const k = ctx.speed();
    const chipText = rel.kind === 'steps' ? '' : `${SIGN[rel.kind]} ${formatNumber(Math.abs(rel.k))}`;
    const chipSign = rel.kind === 'plus' && rel.k < 0 ? '−' : null;
    for (const r of rowEls) r.chip.textContent = chipSign ? `− ${formatNumber(-rel.k)}` : chipText;
    const chips = chipText ? count : 0;
    const chipGap = 0.14 * k;
    const tSteps = chips * chipGap + (chips ? 0.25 * k : 0);
    const stepGap = Math.min(0.22, 2 / count) * k;
    const tLine = tSteps + (count - 1) * stepGap + 0.25 * k;
    const tCard = tLine + 0.5 * k;
    const total = tCard + 0.4 * k;
    layer.setSteps(pairs(), 0);
    let last = -1;
    let lineShown = false;
    let cardShown = false;
    current = play(total, (time) => {
      rowEls.forEach((r, i) => {
        const on = chips > 0 && time >= i * chipGap;
        r.chip.classList.toggle('is-on', on);
        if (chips && passed(last, time, i * chipGap)) sound.click(true);
      });
      const steps = time >= tSteps ? Math.min(count - 1, Math.floor((time - tSteps) / stepGap) + 1) : 0;
      layer.showSteps(steps);
      if (time >= tLine && !lineShown) {
        lineShown = true;
        lineOn = true;
        showLine();
        showButtons();
      }
      if (time >= tCard && !cardShown) {
        cardShown = true;
        showRelationship(rel, story);
        sound.chime();
      }
      last = time;
    });
  }

  function showRelationship(rel, story) {
    const A = h('span', { class: 'n x' }, story?.x ? cap(story.x.short) : 'A');
    const B = h('span', { class: 'n y' }, story?.x ? cap(story.y.short) : 'B');
    if (rel.kind === 'steps') {
      answer.setValue(h('span', { class: 'n x' }, `+${formatNumber(rel.a)}`), ' and ', h('span', { class: 'n y' }, `+${formatNumber(rel.b)}`));
      answer.setSub(A, ` adds ${formatNumber(rel.a)} while `, B, ` adds ${formatNumber(rel.b)}`);
    } else {
      const sign = rel.kind === 'plus' && rel.k < 0 ? '−' : SIGN[rel.kind];
      const kk = Math.abs(rel.k);
      answer.setValue(`${sign} ${formatNumber(kk)}`);
      const rate = story?.rate && rel.kind !== 'plus' ? story.rate(kk, rel.kind) : null;
      answer.setSub(rate ?? [A, ` ${sign} `, num(kk), ' = ', B]);
    }
    answer.setOn(true);
  }

  function main() {
    if (shownRows < count) next();
    else reveal();
  }

  function toggleLine() {
    lineOn = !lineOn;
    showLine();
    showButtons();
  }

  function randomize() {
    const story = ctx.story();
    if (story?.rules) {
      // A story keeps its own starts and A's add; B's add changes
      const base = story.rules.b.add;
      let add = rules.b.add;
      for (let i = 0; i < 20 && add === rules.b.add; i++) {
        add = base >= 20 ? 5 * (6 + Math.floor(Math.random() * 9)) : 2 + Math.floor(Math.random() * 11);
      }
      rules = { a: { ...story.rules.a }, b: { start: story.rules.b.start, add } };
    } else {
      rules = randomRules(randomKind, count, { avoid: rules });
    }
    setControls();
    reset();
  }

  function setHide(v) {
    hide = v;
    if (hideCtl.seg.value !== v) hideCtl.seg.set(v);
    headings();
  }

  function useStory() {
    const story = ctx.story();
    if (story?.rules) {
      ownRules ??= structuredClone(rules);
      rules = structuredClone(story.rules);
    } else if (ownRules) {
      rules = ownRules;
      ownRules = null;
    }
    setControls();
  }

  useStory();
  buildRows();
  headings();
  showButtons();

  return {
    axes,
    enter() {
      fitAxes(true);
      layer.draw();
    },
    leave() {
      stop();
    },
    onStory() {
      useStory();
      reset();
    },
    keys: {
      ' ': () => main(),
      r: () => randomize(),
      l: () => toggleLine(),
      h: () => setHide(nextOf(['none', 'b'], hide)),
    },
  };
}
