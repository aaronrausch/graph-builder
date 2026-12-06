// The math behind every mode, with no drawing. Everything here is tested in
// tests/math.test.js (run: node --test tests/).
//
// A point is [x, y]. An axis is { min, max, line, label }: its smallest and
// largest number, a fine grid line every `line`, and a number every `label`.

import {
  WALK, QUICK_STEP, GRIDS, MAX_AXIS_NUMBERS, MAX_FINE_LINES, NICE_STEPS, ON_AXIS_SHARE, DIFFICULTY,
  RANDOM_TERM_MAX, PATTERN_LIMITS,
} from './config.js';

export const MINUS = '−';

// ---------- Numbers and points ----------

// 1,234 with commas, and a true minus sign: −3
export function formatNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '?';
  const abs = Math.abs(n);
  const shown = Number.isInteger(abs) ? abs : Math.round(abs * 100) / 100;
  return (n < 0 && shown !== 0 ? MINUS : '') + shown.toLocaleString('en-US');
}

const xy = (p) => (Array.isArray(p) ? p : [p.x, p.y]);

// "(3, 5)"
export function formatPoint(x, y) {
  if (Array.isArray(x)) [x, y] = x;
  return `(${formatNumber(x)}, ${formatNumber(y)})`;
}

// Order matters: (3, 5) and (5, 3) are different points
export function samePoint(a, b) {
  if (!a || !b) return false;
  const [ax, ay] = xy(a);
  const [bx, by] = xy(b);
  return ax === bx && ay === by;
}

// A whole number typed into a number field, or null. Commas, spaces and either
// minus sign are fine.
export function parseNumber(text, min, max) {
  const clean = String(text).trim().replace(/[,\s]/g, '').replace(/[−–]/g, '-');
  if (!/^-?\d+$/.test(clean)) return null;
  const n = Number(clean);
  if (!Number.isSafeInteger(n) || n < min || n > max) return null;
  return n;
}

export const ordinal = (n) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
};

export const roman = (q) => ['', 'I', 'II', 'III', 'IV'][q] ?? '';

// Which quadrant a point is in (1 to 4), or 0 on an axis
export function quadrantOf(x, y) {
  if (x === 0 || y === 0) return 0;
  if (x > 0) return y > 0 ? 1 : 4;
  return y > 0 ? 2 : 3;
}

// ---------- Axes ----------

// The two axes for a grid size from the menu ('10', '20' …), first quadrant or four
export function gridAxes(size, quadrants = 1) {
  const grid = GRIDS[size] ?? GRIDS[10];
  const axis = grid[quadrants === 4 ? 'four' : 'one'];
  return { x: { ...axis }, y: { ...axis } };
}

// Every multiple of step from the axis's smallest number to its largest
export function axisValues(axis, step = axis.line) {
  const out = [];
  const first = Math.ceil(axis.min / step - 1e-9);
  const last = Math.floor(axis.max / step + 1e-9);
  for (let i = first; i <= last; i++) out.push(round(i * step));
  return out;
}

const round = (v) => Math.round(v * 1e6) / 1e6 + 0; // + 0 turns −0 into 0

// The nearest grid line to v, kept on the axis
export function snap(v, axis) {
  const s = Math.round(v / axis.line) * axis.line;
  return round(Math.min(axis.max, Math.max(axis.min, s)));
}

export function onGrid([x, y], axes) {
  return x >= axes.x.min && x <= axes.x.max && y >= axes.y.min && y <= axes.y.max;
}

// An axis from 0 that fits `largest`, counting by 1, 2, 5, 10 … with at most
// MAX_AXIS_NUMBERS numbers. Whole numbers keep a fine line while there are
// few enough of them.
function niceAxis(largest) {
  if (largest <= 10) return { min: 0, max: 10, line: 1, label: 1 };
  for (const step of NICE_STEPS) {
    if (Math.ceil(largest / step) > MAX_AXIS_NUMBERS) continue;
    let max = Math.ceil(largest / step) * step;
    if (step === 1 && max === 11) max = 12;
    return { min: 0, max, line: max <= MAX_FINE_LINES ? 1 : step, label: step };
  }
  const step = NICE_STEPS.at(-1);
  return { min: 0, max: Math.ceil(largest / step) * step, line: step, label: step };
}

// Patterns' Same scale: both axes count the same way, so a pattern that
// grows faster looks steeper.
export function sameAxes(largestX, largestY) {
  const axis = niceAxis(Math.max(largestX, largestY, 0));
  return { x: { ...axis }, y: { ...axis } };
}

// Patterns' Fit scale (and Story's): one axis on its own, counting by its
// rule's add when that makes 4 to 12 numbers, otherwise by 1, 2, 5 or 10.
export function fitAxis(largest, add = 1) {
  if (add > 1) {
    const count = Math.ceil(Math.max(largest, add) / add);
    if (count >= 4 && count <= MAX_AXIS_NUMBERS) return { min: 0, max: count * add, line: add, label: add };
  }
  return niceAxis(Math.max(largest, 0));
}

// ---------- The walk ----------

// The grid lines a walk passes from 0 to target, ending exactly on target
function stepsTo(target, line) {
  const out = [];
  let v = 0;
  for (let guard = 0; Math.abs(target - v) > 1e-9 && guard < 10000; guard++) {
    const next = target > 0
      ? Math.min(target, (Math.floor(v / line + 1e-9) + 1) * line)
      : Math.max(target, (Math.ceil(v / line - 1e-9) - 1) * line);
    v = round(next);
    out.push(v);
  }
  return out;
}

// The walk to (x, y): the dot appears at the origin, walks over x one grid
// line at a time, turns, walks up y, and lands. Times in seconds, multiplied
// by speed (SPEEDS in config.js). At Normal speed it never takes longer than
// WALK.maxSeconds: a long walk takes shorter steps. quick ('x' or 'y') walks
// that way fast (Missing's reveal walks the known number quickly).
export function walkTimeline(x, y, axes, speed = 1, { quick = null } = {}) {
  const xs = stepsTo(x, axes.x.line);
  const ys = stepsTo(y, axes.y.line);
  const slow = (quick === 'x' ? 0 : xs.length) + (quick === 'y' ? 0 : ys.length);
  const fast = xs.length + ys.length - slow;
  const fixed = WALK.start + WALK.land + (xs.length && ys.length ? WALK.turn : 0) + fast * QUICK_STEP;
  const step = slow ? Math.min(WALK.step, (WALK.maxSeconds - fixed) / slow) : WALK.step;
  const steps = [];
  let t = WALK.start * speed;
  const add = (axis, list, each) => {
    let from = 0;
    for (const to of list) {
      steps.push({ axis, from, to, t0: t, t1: t + each * speed });
      t += each * speed;
      from = to;
    }
  };
  add('x', xs, quick === 'x' ? QUICK_STEP : step);
  if (xs.length && ys.length) t += WALK.turn * speed;
  add('y', ys, quick === 'y' ? QUICK_STEP : step);
  const land = { t0: t, t1: t + WALK.land * speed };
  return { start: { t0: 0, t1: WALK.start * speed }, steps, land, total: land.t1, stepTime: step * speed };
}

// ---------- Random points ----------

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

// A repeatable random number generator: the same seed gives the same numbers,
// so a test or a check that uses one gives the same result every time
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// Any point on these axes, counting by step: about 1 in 5 on an axis, because
// points like (4, 0) are the ones students most often get wrong.
export function randomPointOn(axes, { step, rng = Math.random, avoid = null, onAxis = ON_AXIS_SHARE } = {}) {
  const xs = axisValues(axes.x, step ?? axes.x.line);
  const ys = axisValues(axes.y, step ?? axes.y.line);
  const nx = xs.filter((v) => v !== 0);
  const ny = ys.filter((v) => v !== 0);
  for (let tries = 0; tries < 50; tries++) {
    let x = pick(nx, rng);
    let y = pick(ny, rng);
    if (rng() < onAxis) {
      if (rng() < 0.5) x = 0;
      else y = 0;
    }
    if (!samePoint([x, y], avoid)) return [x, y];
  }
  return [pick(nx, rng), pick(ny, rng)];
}

// A point for Solve or Missing at a difficulty (DIFFICULTY in config.js).
// Returns { point, grid } where grid is the grid size it needs.
export function randomPoint(difficulty, { quadrants = 1, rng = Math.random, avoid = null, onAxis } = {}) {
  const name = difficulty === 'mixed' ? pick(['ten', 'two', 'five'], rng) : (DIFFICULTY[difficulty] ? difficulty : 'ten');
  const { grid, step } = DIFFICULTY[name];
  const axes = gridAxes(grid, quadrants);
  return { point: randomPointOn(axes, { step, rng, avoid, onAxis }), grid };
}

// ---------- Patterns ----------

export function patternTerms(start, add, count) {
  return Array.from({ length: count }, (_, i) => start + i * add);
}

export function pairsFrom(termsA, termsB) {
  return termsA.map((a, i) => [a, termsB[i]]);
}

// Every q is k times its p (k a whole number), or null
function timesOf(p, q) {
  let k = null;
  for (let i = 0; i < p.length; i++) {
    if (p[i] === 0) {
      if (q[i] !== 0) return null;
      continue;
    }
    const r = q[i] / p[i];
    if (!Number.isInteger(r) || r < 1) return null;
    if (k === null) k = r;
    else if (k !== r) return null;
  }
  return k;
}

// How Pattern B compares to Pattern A, the clearest true way:
// times (every B is k times its A), else divide (every A is k times its B),
// else plus (every B is k more than its A; k can be negative), else steps
// (A grows by a while B grows by b).
export function relationship(termsA, termsB) {
  const k = timesOf(termsA, termsB);
  if (k !== null) return { kind: 'times', k };
  const d = timesOf(termsB, termsA);
  if (d !== null && d > 1) return { kind: 'divide', k: d };
  const diff = termsB[0] - termsA[0];
  if (termsB.every((b, i) => b - termsA[i] === diff)) return { kind: 'plus', k: diff };
  return { kind: 'steps', a: termsA[1] - termsA[0], b: termsB[1] - termsB[0] };
}

// Random rules for Patterns: 'times' (both start at 0, B's add is 2, 3 or 4
// times A's), 'plus' (the same add, different starts), 'steps', or 'any'.
// Every term stays at or under max.
export function randomRules(kind = 'any', count = 6, { rng = Math.random, avoid = null, max = RANDOM_TERM_MAX, multiple = 1 } = {}) {
  const [startMin, startMax] = PATTERN_LIMITS.start;
  const [, addMax] = PATTERN_LIMITS.add;
  const int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const n = count - 1;
  const m = multiple;
  for (let tries = 0; tries < 200; tries++) {
    const k = kind === 'any' ? pick(['times', 'plus', 'steps'], rng) : kind;
    let rules;
    if (k === 'times') {
      const times = int(2, 4);
      const top = Math.floor(max / (times * n * m));
      if (top < 1) continue;
      const add = int(1, Math.min(top, Math.floor(addMax / m))) * m;
      rules = { a: { start: 0, add }, b: { start: 0, add: add * times } };
    } else if (k === 'plus') {
      const aStart = int(0, Math.floor(10 / m)) * m;
      const bStart = aStart + int(1, Math.floor((startMax - aStart) / m)) * m;
      const top = Math.floor((max - bStart) / (n * m));
      if (top < 1 || bStart > startMax) continue;
      const add = int(1, Math.min(top, Math.floor(addMax / m))) * m;
      rules = { a: { start: aStart, add }, b: { start: bStart, add } };
    } else {
      const a = { start: int(0, 5) * m, add: int(1, Math.min(6, Math.floor(addMax / m))) * m };
      const b = { start: int(0, 5) * m, add: int(1, Math.min(6, Math.floor(addMax / m))) * m };
      if (a.start + n * a.add > max || b.start + n * b.add > max) continue;
      if (relationship(patternTerms(a.start, a.add, count), patternTerms(b.start, b.add, count)).kind !== 'steps') continue;
      rules = { a, b };
    }
    if (rules.a.start < startMin || rules.b.start > startMax || rules.b.add > addMax) continue;
    if (avoid && rules.a.start === avoid.a.start && rules.a.add === avoid.a.add
      && rules.b.start === avoid.b.start && rules.b.add === avoid.b.add) continue;
    return rules;
  }
  return { a: { start: 0, add: 3 }, b: { start: 0, add: 6 } };
}

// ---------- Find ----------

// The rules. n is a number, except quadrant ([q, m]) and reflect ([a, b]).
// four: only offered with four quadrants. line: the points it finds lie on a line.
export const FIND_RULES = {
  sum: { name: 'x + y = n', range: [0, 20] },
  more: { name: 'y is n more than x', range: [0, 10] },
  times: { name: 'y is n times x', range: [1, 10] },
  product: { name: 'x × y = n', range: [1, 100] },
  xis: { name: 'x is n', range: [-100, 100] },
  yis: { name: 'y is n', range: [-100, 100] },
  match: { name: 'x and y match', range: null },
  quadrant: { name: 'In a quadrant', range: [1, 3], four: true },
  reflect: { name: 'Reflections', range: [1, 10], four: true },
};
export const FIND_RULE_NAMES = Object.keys(FIND_RULES);

function fits(rule, n, x, y) {
  switch (rule) {
    case 'sum': return x + y === n;
    case 'more': return y === x + n;
    case 'times': return y === n * x;
    case 'product': return x * y === n;
    case 'xis': return x === n;
    case 'yis': return y === n;
    case 'match': return x === y;
    case 'quadrant': return quadrantOf(x, y) === n[0] && Math.abs(x) <= n[1] && Math.abs(y) <= n[1];
    case 'reflect': return Math.abs(x) === Math.abs(n[0]) && Math.abs(y) === Math.abs(n[1]);
    default: return false;
  }
}

// Every grid crossing that fits the rule, sorted by x (then y)
export function findPoints(rule, n, axes) {
  const out = [];
  for (const x of axisValues(axes.x)) {
    for (const y of axisValues(axes.y)) {
      if (fits(rule, n, x, y)) out.push([x, y]);
    }
  }
  return out;
}

// Right or wrong, and the working for the message. work and not are tokens:
// { x: 2 } is an x number, { y: 5 } a y number, anything else plain text.
// "(2, 6): 2 + 6 = 8, not 7" is work [{x:2},' + ',{y:6},' = ',8] and not 7.
export function checkPoint(rule, n, point) {
  const [x, y] = xy(point);
  const ok = fits(rule, n, x, y);
  let work;
  let not = null;
  switch (rule) {
    case 'sum':
      work = [{ x }, ' + ', { y }, ' = ', x + y];
      if (!ok) not = n;
      break;
    case 'more':
      work = [{ x }, ' + ', n, ' = ', ok ? { y } : x + n];
      if (!ok) not = { y };
      break;
    case 'times':
      work = [n, ' × ', { x }, ' = ', ok ? { y } : n * x];
      if (!ok) not = { y };
      break;
    case 'product':
      work = [{ x }, ' × ', { y }, ' = ', x * y];
      if (!ok) not = n;
      break;
    case 'xis':
      work = ['x is ', { x }];
      if (!ok) not = n;
      break;
    case 'yis':
      work = ['y is ', { y }];
      if (!ok) not = n;
      break;
    case 'match':
      work = [{ x }, ' and ', { y }, ok ? ' match' : ' don’t match'];
      break;
    case 'quadrant': {
      const q = quadrantOf(x, y);
      if (ok) work = [`In quadrant ${roman(q)}`];
      else if (q === 0) work = ['On an axis'];
      else if (q !== n[0]) {
        work = [`In quadrant ${roman(q)}`];
        not = roman(n[0]);
      } else work = [`More than ${n[1]} from an axis`];
      break;
    }
    case 'reflect': {
      const [a, b] = n;
      if (!ok) work = ['Not a flip of ', ...pointTokens(a, b)];
      else if (x === a && y === b) work = ['The point itself'];
      else if (y === b) work = ['Flip over the y-axis'];
      else if (x === a) work = ['Flip over the x-axis'];
      else work = ['Flip over both axes'];
      break;
    }
    default:
      work = [];
  }
  return { ok, work, not };
}

export const pointTokens = (x, y) => ['(', { x }, ', ', { y }, ')'];

// Tokens as plain text, for tests and screen readers
export function workText(tokens) {
  return [tokens].flat().map((t) => {
    if (t == null) return '';
    if (typeof t === 'number') return formatNumber(t);
    if (typeof t === 'string') return t;
    if ('x' in t) return formatNumber(t.x);
    if ('y' in t) return formatNumber(t.y);
    return '';
  }).join('');
}

// True when every point lies on one straight line (2 or more points)
export function onALine(points) {
  const pts = points.map(xy);
  if (pts.length < 2) return false;
  const [x0, y0] = pts[0];
  const other = pts.find(([x, y]) => x !== x0 || y !== y0);
  if (!other) return false;
  const [dx, dy] = [other[0] - x0, other[1] - y0];
  return pts.every(([x, y]) => dx * (y - y0) - dy * (x - x0) === 0);
}

// A random Find rule with 4 to 11 points on these axes
export function randomFindRule(axes, { quadrants = 1, rng = Math.random, avoid = null } = {}) {
  const names = FIND_RULE_NAMES.filter((r) => quadrants === 4 || !FIND_RULES[r].four);
  const maxX = axes.x.max;
  for (let tries = 0; tries < 300; tries++) {
    const rule = pick(names, rng);
    let n;
    if (rule === 'quadrant') n = [1 + Math.floor(rng() * 4), 2 + Math.floor(rng() * 2)];
    else if (rule === 'reflect') {
      const vals = axisValues({ min: axes.x.line, max: maxX, line: axes.x.line });
      n = [pick(vals, rng), pick(vals, rng)];
    } else if (rule === 'match') n = null;
    else {
      const [lo, hi] = FIND_RULES[rule].range;
      const step = rule === 'product' ? 1 : axes.x.line;
      const vals = axisValues({ min: Math.max(lo, axes.x.min), max: Math.min(hi, maxX * (rule === 'sum' ? 2 : 1)), line: step });
      n = pick(vals.length ? vals : [lo], rng);
    }
    const count = findPoints(rule, n, axes).length;
    if (count < 4 || count > 11) continue;
    if (avoid && avoid.rule === rule && JSON.stringify(avoid.n) === JSON.stringify(n)) continue;
    return { rule, n };
  }
  return { rule: 'sum', n: Math.min(7, maxX) };
}

// ---------- Missing ----------

// A Missing problem. Coordinate: a point with one number to find ('x' or
// 'y'). Term: two rules with one term to find (in 'a' or 'b').
export function missingProblem(kind, which = 'random', difficulty = 'ten', { quadrants = 1, rng = Math.random, avoid = null } = {}) {
  const side = (a, b) => (which === a || which === b ? which : (rng() < 0.5 ? a : b));
  if (kind === 'term') {
    const count = 5 + Math.floor(rng() * 4);
    const size = { ten: [30, 1], two: [60, 2], five: [100, 5] }[difficulty === 'mixed' ? pick(['ten', 'two', 'five'], rng) : difficulty] ?? [30, 1];
    const rules = randomRules('any', count, { rng, max: size[0], multiple: size[1], avoid: avoid?.rules });
    const index = 2 + Math.floor(rng() * (count - 2));
    return { kind, rules, count, index, missing: side('a', 'b') };
  }
  const { point, grid } = randomPoint(difficulty, { quadrants, rng, onAxis: 0, avoid: avoid?.point });
  return { kind: 'coordinate', point, grid, missing: side('x', 'y') };
}
