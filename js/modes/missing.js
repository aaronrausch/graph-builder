// Missing: the class is given all but one number and finds it; Reveal counts
// to it. Coordinate: a point with one number "?". Term: Patterns' table with
// one term "?".

import { DEFAULTS, DIFFICULTY, PATTERN_LIMITS } from '../config.js';
import { h, stepper, numberRow, button, group, field, select, segmented, pair, num, prompt, workRow } from '../ui.js';
import {
  missingProblem, gridAxes, patternTerms, fitAxis, randomPointOn, samePoint, ordinal, formatNumber,
} from '../math.js';
import { play, passed } from '../anim.js';
import { walk, drop } from '../walk.js';
import * as sound from '../sound.js';
import { storyAxes, pointCard, walkWorking, xyControls, nextOf } from './shared.js';

const many = (side) => side.many ?? side.short;

export function createMissingMode(ctx) {
  const { stage, layer, controls, out } = ctx;
  let kind = 'coordinate';
  let whichC = 'y';
  let whichT = 'b';
  let difficulty = DEFAULTS.difficulty;
  let hide = 'none';        // 'none', 'answer' or 'all'
  let revealed = false;
  let current = null;
  let pending = null;       // Term's drop, waiting for the count to finish
  let runId = 0;
  // The problem now
  let coord = { point: [3, 7], grid: '10', missing: 'y', place: null };
  let term = { rules: structuredClone(DEFAULTS.rules), count: 6, index: 4, missing: 'b' };

  if (ctx.worst) {
    kind = 'term';
    term = { rules: { a: { start: 20, add: 20 }, b: { start: 20, add: 20 } }, count: PATTERN_LIMITS.terms[1], index: 9, missing: 'b' };
  }

  // ---------- Left column ----------

  const kindSeg = segmented([['coordinate', 'Coordinate'], ['term', 'Term']], kind, (v) => setKind(v), { label: 'Missing' });
  const whichCSeg = segmented([['x', 'x'], ['y', 'y'], ['random', 'Random']], whichC, (v) => { whichC = v; newProblem(); }, { label: 'Which' });
  const whichTSeg = segmented([['a', 'A'], ['b', 'B'], ['random', 'Random']], whichT, (v) => { whichT = v; newProblem(); }, { label: 'Which' });
  const whichCField = field('Which', whichCSeg);
  const whichTField = field('Which', whichTSeg);
  const diffMenu = select(Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), difficulty, (v) => {
    difficulty = v;
    newProblem();
  }, { label: 'Difficulty' });
  const diffField = field('Difficulty', diffMenu);
  const primary = button('Reveal', () => main(), { primary: true, title: 'Reveal (Space)' });

  // By hand, Coordinate: x and y (the missing one shows "?"). The arrow keys
  // and a click on the grid move the point too.
  const xy = xyControls({ x: coord.point[0], y: coord.point[1], onChange: (p) => setPoint(p) });
  // By hand, Term: the two rules, how many terms, and which one is missing
  const lim = PATTERN_LIMITS;
  const ruleStepper = (name, which, part, range) => stepper({
    name, value: term.rules[which][part], min: range[0], max: range[1], onChange: (v) => {
      term.rules[which][part] = v;
      setTerm();
    },
  });
  const sA = ruleStepper('Pattern A start', 'a', 'start', lim.start);
  const aA = ruleStepper('Pattern A add', 'a', 'add', lim.add);
  const sB = ruleStepper('Pattern B start', 'b', 'start', lim.start);
  const aB = ruleStepper('Pattern B add', 'b', 'add', lim.add);
  const countCtl = stepper({ name: 'Terms', value: term.count, min: lim.terms[0], max: lim.terms[1], onChange: (v) => { term.count = v; setTerm(); } });
  const indexCtl = stepper({ name: 'Missing term', value: term.index + 1, min: 1, max: term.count, onChange: (v) => { term.index = v - 1; setTerm(); } });
  const termControls = group(
    h('div', { class: 'rule-head x' }, h('span', { class: 'letter' }, 'A'), h('span', {}, 'Start and add')),
    h('div', { class: 'row' }, sA, aA),
    h('div', { class: 'rule-head y' }, h('span', { class: 'letter' }, 'B'), h('span', {}, 'Start and add')),
    h('div', { class: 'row' }, sB, aB),
    numberRow('Terms', countCtl),
    numberRow('Missing term', indexCtl),
  );
  const hideSeg = segmented([['none', 'Nothing'], ['answer', 'Answer'], ['all', 'All']], hide, (v) => setHide(v), { label: 'Hide', title: 'Hide (H)' });

  controls.append(
    field('Missing', kindSeg),
    whichCField,
    whichTField,
    diffField,
    group(button('New problem', () => newProblem(), { title: 'New problem (R)' }), primary),
    xy.el,
    termControls,
    field('Hide', hideSeg),
  );

  // ---------- Right column ----------

  const question = prompt();
  const thA = h('div', { class: 'th x' }, h('span', { class: 'letter' }, 'A'), h('span', { class: 'rule' }));
  const thB = h('div', { class: 'th y' }, h('span', { class: 'letter' }, 'B'), h('span', { class: 'rule' }));
  const table = h('div', { class: 'ptable', role: 'table', 'aria-label': 'Patterns A and B' });
  const answer = pointCard('Point');
  const walkWork = walkWorking();
  const countRow = workRow('Add');
  const working = h('div', { class: 'work-list' }, walkWork.el, countRow);
  out.append(question, table, answer, working);
  let cells = [];

  // ---------- Problems ----------

  const termValues = () => ({
    a: patternTerms(term.rules.a.start, term.rules.a.add, term.count),
    b: patternTerms(term.rules.b.start, term.rules.b.add, term.count),
  });
  const termPair = (i) => {
    const t = termValues();
    return [t.a[i], t.b[i]];
  };

  function axes() {
    const story = ctx.story();
    if (kind === 'coordinate') {
      if (story?.x) return storyAxes(story);
      return gridAxes(coord.grid, ctx.quadrants());
    }
    const t = termValues();
    return { x: fitAxis(Math.max(...t.a), term.rules.a.add), y: fitAxis(Math.max(...t.b), term.rules.b.add) };
  }

  function newProblem() {
    stop();
    const story = ctx.story();
    if (kind === 'coordinate') {
      const missing = whichC === 'random' ? (Math.random() < 0.5 ? 'x' : 'y') : whichC;
      if (story?.places) {
        const others = story.places.filter((pl) => !samePoint(pl.at, coord.point));
        const place = others[Math.floor(Math.random() * others.length)];
        coord = { point: [...place.at], grid: '10', missing, place };
      } else if (story?.x) {
        coord = { point: randomPointOn(storyAxes(story), { avoid: coord.point, onAxis: 0 }), grid: '10', missing, place: null };
      } else {
        const p = missingProblem('coordinate', whichC, difficulty, { quadrants: ctx.quadrants(), avoid: { point: coord.point } });
        coord = { point: p.point, grid: p.grid, missing: p.missing, place: null };
      }
    } else {
      const p = missingProblem('term', whichT, difficulty, { avoid: { rules: term.rules } });
      term = { rules: p.rules, count: p.count, index: p.index, missing: p.missing };
      if (story?.rules) {
        term.rules = structuredClone(story.rules);
        term.count = 5 + Math.floor(Math.random() * 4);
        term.index = 2 + Math.floor(Math.random() * (term.count - 2));
      }
    }
    setControls();
    show();
  }

  function setControls() {
    xy.setAxes(axes());
    xy.set(coord.point);
    xy.sx.setHidden(kind === 'coordinate' && coord.missing === 'x' && !revealed);
    xy.sy.setHidden(kind === 'coordinate' && coord.missing === 'y' && !revealed);
    sA.set(term.rules.a.start);
    aA.set(term.rules.a.add);
    sB.set(term.rules.b.start);
    aB.set(term.rules.b.add);
    countCtl.set(term.count);
    indexCtl.setRange(1, term.count);
    indexCtl.set(term.index + 1);
  }

  // A problem set by hand
  function setPoint(p) {
    stop();
    coord = { ...coord, point: p, place: ctx.story()?.places?.find((pl) => samePoint(pl.at, p)) ?? null };
    show();
  }
  function setTerm() {
    stop();
    term.index = Math.min(term.index, term.count - 1);
    indexCtl.setRange(1, term.count);
    indexCtl.set(term.index + 1);
    show();
  }

  // ---------- Showing a problem ----------

  function show() {
    revealed = false;
    showButtons();
    layer.clear({ fade: false });
    layer.setGuides([]);
    layer.setLine(null);
    walkWork.show(false);
    countRow.setShown(false);
    xy.sx.setHidden(kind === 'coordinate' && coord.missing === 'x');
    xy.sy.setHidden(kind === 'coordinate' && coord.missing === 'y');
    if (kind === 'coordinate') showCoordinate();
    else showTerm();
    ctx.syncStage(true);
    ctx.fit();
  }

  function showCoordinate() {
    const story = ctx.story();
    const [x, y] = coord.point;
    const values = coord.missing === 'x' ? [null, y] : [x, null];
    table.hidden = true;
    layer.setPlaces(story?.places ?? null, { on: (pl) => samePoint(pl.at, coord.point) });
    layer.add(coord.point, { values, newest: true });
    // The known number's guide runs from its axis to the point
    layer.setGuides([{ at: coord.point, axis: coord.missing === 'x' ? 'y' : 'x', cls: 'strong' }]);
    answer.setLabel('Point');
    answer.showPoint(coord.point, { values });
    answer.setSub(story?.x ? '' : h('span', {}, '(', h('span', { class: 'n x' }, 'x'), ', ', h('span', { class: 'n y' }, 'y'), ')'));
    answer.setOn(false);
    const side = coord.missing === 'x' ? 'x' : 'y';
    const letter = h('span', { class: `n ${side}` }, side);
    if (coord.place) question.replaceChildren(`How many ${many(story[side])} is the ${coord.place.name}?`);
    else if (story?.x) question.replaceChildren(`How many ${many(story[side])}?`);
    else question.replaceChildren('What is ', letter, '?');
  }

  function showTerm() {
    const story = ctx.story();
    const t = termValues();
    layer.setPlaces(null);
    table.hidden = false;
    buildTable();
    t.a.forEach((a, i) => {
      if (i !== term.index) layer.add([a, t.b[i]], { newest: false, fade: false });
    });
    const side = term.missing === 'a' ? 'x' : 'y';
    const letter = term.missing === 'a' ? 'A' : 'B';
    const [a, b] = termPair(term.index);
    answer.setLabel(`${ordinal(term.index + 1)} term of ${story?.x ? story[side].short : letter}`);
    answer.setValue(h('span', { class: 'n q' }, '?'));
    answer.setSub(pair(term.missing === 'a' ? null : a, term.missing === 'b' ? null : b));
    answer.setOn(false);
    if (story?.x) {
      question.replaceChildren(term.missing === 'b'
        ? `How many ${many(story.y)} at ${story.x.say(a)}?`
        : `How many ${many(story.x)} for ${story.y.say(b)}?`);
    } else {
      question.replaceChildren('What is the ', `${ordinal(term.index + 1)} term of `, h('span', { class: `n ${side}` }, letter), '?');
    }
  }

  function buildTable() {
    const story = ctx.story();
    const t = termValues();
    thA.children[0].textContent = story?.x ? cap(story.x.short) : 'A';
    thB.children[0].textContent = story?.x ? cap(story.y.short) : 'B';
    thA.children[1].replaceChildren(`Start ${formatNumber(term.rules.a.start)}`, h('br'), `add ${formatNumber(term.rules.a.add)}`);
    thB.children[1].replaceChildren(`Start ${formatNumber(term.rules.b.start)}`, h('br'), `add ${formatNumber(term.rules.b.add)}`);
    const pairHead = h('div', { class: 'th' }, h('span', { class: 'letter' }, h('span', { class: 'n x' }, 'A'), ', ', h('span', { class: 'n y' }, 'B')), h('span', { class: 'rule' }, 'Pairs', h('br'), ' '));
    table.replaceChildren(thA, h('div', { class: 'th' }), thB, pairHead);
    cells = t.a.map((a, i) => {
      const b = t.b[i];
      const hidden = i === term.index;
      const qa = hidden && term.missing === 'a';
      const qb = hidden && term.missing === 'b';
      const row = {
        a: h('div', { class: `td a${qa ? ' q' : ''}` }, h('span', {}, qa ? '?' : formatNumber(a))),
        mid: h('div', { class: 'td mid' }),
        b: h('div', { class: `td b${qb ? ' q' : ''}` }, h('span', {}, qb ? '?' : formatNumber(b))),
        pair: h('div', { class: 'td pair-cell' }, pair(qa ? null : a, qb ? null : b)),
      };
      table.append(row.a, row.mid, row.b, row.pair);
      return row;
    });
    table.classList.toggle('is-compact', term.count > 7);
  }

  function showButtons() {
    primary.textContent = revealed ? 'Next problem' : 'Reveal';
    primary.title = revealed ? 'Next problem (Space)' : 'Reveal (Space)';
  }

  // ---------- Reveal ----------

  // Stops what's running, drawing its end at once (a Term reveal's drop too)
  function stop() {
    runId++;
    if (current?.running) current.finish();
    if (pending) {
      const startDrop = pending;
      pending = null;
      startDrop().finish();
    }
    current = null;
  }

  function reveal() {
    if (revealed) return;
    stop();
    revealed = true;
    showButtons();
    if (kind === 'coordinate') revealCoordinate();
    else revealTerm();
  }

  // The dot walks the known way quickly, then the missing way step by step
  function revealCoordinate() {
    const p = coord.point;
    const quick = coord.missing === 'x' ? 'y' : 'x';
    const old = layer.find(p);
    if (old) layer.remove(old, { fade: false });
    layer.setGuides([]);
    const masked = hide !== 'none';
    walkWork.set({ x: 0, y: 0 }, { target: p });
    walkWork.show(hide !== 'all');
    current = walk(stage, layer, p, {
      speed: ctx.speed(),
      quick,
      fadeGuides: ctx.fadeGuides(),
      values: masked ? (coord.missing === 'x' ? [null, p[1]] : [p[0], null]) : null,
      onProgress: (v) => walkWork.set(v, { target: p }),
      onLand: () => {
        if (!masked) showAnswer();
        sound.chime();
      },
    });
  }

  function showAnswer() {
    const story = ctx.story();
    if (kind === 'coordinate') {
      const p = coord.point;
      const pt = layer.find(p);
      if (pt) layer.setValues(pt, p);
      answer.showPoint(p, { story });
      if (!story?.x) answer.setSub(h('span', {}, '(', h('span', { class: 'n x' }, 'x'), ', ', h('span', { class: 'n y' }, 'y'), ')'));
      xy.sx.setHidden(false);
      xy.sy.setHidden(false);
    } else {
      const [a, b] = termPair(term.index);
      const row = cells[term.index];
      const cell = term.missing === 'a' ? row.a : row.b;
      cell.classList.remove('q');
      cell.firstChild.textContent = formatNumber(term.missing === 'a' ? a : b);
      row.pair.replaceChildren(pair(a, b));
      const pt = layer.find([a, b]);
      if (pt) layer.setValues(pt, [a, b]);
      answer.setValue(num(term.missing === 'a' ? a : b, term.missing === 'a' ? 'x' : 'y'));
      answer.setSub(pair(a, b));
      if (story?.x) answer.setSub(`${story.x.say(a)}, ${story.y.say(b)}`);
    }
    answer.setOn(true);
    if (hide !== 'all') {
      if (kind === 'coordinate') {
        walkWork.set({ x: coord.point[0], y: coord.point[1] }, { target: coord.point });
        walkWork.show(true);
      } else {
        countRow.setShown(true);
      }
    }
    ctx.fit();
  }

  // Skip count down the column by the rule, fill the "?", and drop the pair
  function revealTerm() {
    const k = ctx.speed();
    const col = term.missing === 'a' ? 'a' : 'b';
    const rule = term.rules[col];
    const values = patternTerms(rule.start, rule.add, term.index + 1);
    const [a, b] = termPair(term.index);
    const masked = hide !== 'none';
    const gap = Math.min(0.4, 3 / values.length) * k;
    const total = values.length * gap + 0.2 * k;
    countRow.setLabel(`${rule.add < 0 ? 'Take away' : 'Add'} ${formatNumber(Math.abs(rule.add))}`);
    countRow.setShown(hide !== 'all');
    let last = -1;
    const axis = col === 'a' ? 'x' : 'y';
    current = play(total, (t, done) => {
      const n = Math.min(values.length, Math.floor(t / gap) + 1);
      const shownValues = values.slice(0, n).map((v, i) => (i === values.length - 1 && masked ? '?' : formatNumber(v)));
      countRow.setMath(shownValues.map((v, i) => [i ? ', ' : '', v === '?' ? h('span', { class: 'n q' }, '?') : num(v, axis)]));
      cells.forEach((row, i) => {
        row[col].classList.toggle('is-new', i === n - 1 && !done);
      });
      values.forEach((_, i) => {
        if (passed(last, t, i * gap)) sound.click(true);
      });
      last = t;
    });
    const row = cells[term.index];
    const startDrop = () => {
      if (!masked) {
        const cell = col === 'a' ? row.a : row.b;
        cell.classList.remove('q');
        cell.firstChild.textContent = formatNumber(col === 'a' ? a : b);
        row.pair.replaceChildren(pair(a, b));
      }
      current = drop(stage, layer, [a, b], {
        from: { x: row.a.firstChild, y: row.b.firstChild },
        speed: k,
        fadeGuides: ctx.fadeGuides(),
        values: masked ? (col === 'a' ? [null, b] : [a, null]) : null,
        onLand: () => {
          if (!masked) showAnswer();
          sound.chime();
          const t = termValues();
          layer.setLine([[t.a[0], t.b[0]], [t.a.at(-1), t.b.at(-1)]]);
        },
      });
      return current;
    };
    pending = startDrop;
    const id = runId;
    current.done.then((finished) => {
      if (!finished || id !== runId || pending !== startDrop) return;
      pending = null;
      startDrop();
    });
  }

  function main() {
    if (revealed) newProblem();
    else reveal();
  }

  // ---------- Settings ----------

  function setKind(v) {
    kind = v;
    if (kindSeg.value !== v) kindSeg.set(v);
    showKind();
    newProblem();
  }

  function showKind() {
    const story = ctx.story();
    whichCField.classList.toggle('is-off', kind !== 'coordinate');
    whichTField.classList.toggle('is-off', kind !== 'term');
    diffField.classList.toggle('is-off', Boolean(story));
    xy.el.hidden = kind !== 'coordinate';
    termControls.hidden = kind !== 'term';
    table.hidden = kind !== 'term';
    // Each kind has its own working: Over and Up, or the skip count
    walkWork.el.hidden = kind !== 'coordinate';
    countRow.hidden = kind !== 'term';
  }

  function setHide(v) {
    hide = v;
    if (hideSeg.value !== v) hideSeg.set(v);
    if (!revealed || current?.running) return;
    if (v === 'none') showAnswer();
    else if (v === 'all') {
      walkWork.show(false);
      countRow.setShown(false);
    }
  }

  function pickMode() {
    if (ctx.name !== document.body.dataset.mode) return;
    stage.setPicker(kind === 'coordinate' ? {
      pick: (p) => {
        xy.set(p);
        setPoint(p);
      },
    } : null);
  }

  function storyChanged() {
    const story = ctx.story();
    if (story?.places) {
      const place = story.places[0];
      coord = { point: [...place.at], grid: '10', missing: coord.missing, place };
    } else if (story?.x) {
      coord = { point: randomPointOn(storyAxes(story), { onAxis: 0 }), grid: '10', missing: coord.missing, place: null };
      term = { ...term, rules: structuredClone(story.rules) };
    } else {
      coord.place = null;
    }
    showKind();
    setControls();
  }

  storyChanged();
  show();

  return {
    axes,
    enter() {
      ctx.syncStage(true);
      xy.setAxes(axes());
      pickMode();
    },
    leave() {
      stop();
    },
    onStory() {
      stop();
      storyChanged();
      show();
      pickMode();
    },
    onQuadrants() {
      stop();
      if (ctx.quadrants() !== 4) coord.point = coord.point.map(Math.abs);
      xy.setAxes(axes());
      xy.set(coord.point);
      if (ctx.name === document.body.dataset.mode) show();
    },
    keys: {
      ' ': () => main(),
      r: () => newProblem(),
      h: () => setHide(nextOf(['none', 'answer', 'all'], hide)),
      arrow: (dx, dy) => {
        if (kind !== 'coordinate') return;
        // The arrow keys move the point (a problem by hand). The hidden number
        // moves too, since the class can see the point anyway.
        const [x, y] = coord.point;
        const a = stage.axes;
        const nx = Math.min(a.x.max, Math.max(a.x.min, x + dx * a.x.line));
        const ny = Math.min(a.y.max, Math.max(a.y.min, y + dy * a.y.line));
        if (nx === x && ny === y) return;
        xy.set([nx, ny]);
        setPoint([nx, ny]);
      },
    },
  };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
