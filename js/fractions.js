// Fractions for the line plot, with no drawing. Tested in tests/fractions.test.js.
//
// A fraction is [numerator, denominator], such as [3, 8] for 3/8. The line
// plot's marks are a step: 2 (halves), 4 (quarters) or 8 (eighths).

import { LINEPLOT } from './config.js';

export function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}
const lcm = (a, b) => (a / gcd(a, b)) * b;

export function simplify([n, d]) {
  if (d < 0) [n, d] = [-n, -d];
  const g = gcd(n, d);
  return [n / g + 0, d / g];
}

export const valueOf = ([n, d]) => n / d;
export const compare = (a, b) => a[0] * b[1] - b[0] * a[1];
export const add = (a, b) => simplify([a[0] * b[1] + b[0] * a[1], a[1] * b[1]]);
export const sub = (a, b) => add(a, [-b[0], b[1]]);
export const same = (a, b) => compare(a, b) === 0;
export const key = (f) => simplify(f).join('/');

// How many steps (eighths, say) a fraction is: 3/4 is 6 eighths. Not always
// a whole number (a fair share can fall between marks).
export const toSteps = ([n, d], step) => (n * step) / d;
export const fromSteps = (k, step) => simplify([k, step]);

// 11/8 as a mixed number: { whole: 1, num: 3, den: 8 }. 2 is { whole: 2,
// num: 0 }; 3/8 is { whole: 0, num: 3, den: 8 }.
export function mixedNumber(f) {
  const [n, d] = simplify(f);
  const sign = n < 0 ? -1 : 1;
  const whole = Math.floor(Math.abs(n) / d);
  return { sign, whole, num: Math.abs(n) - whole * d, den: d };
}

// "1 3/8", for tests and screen readers
export function formatFraction(f) {
  const { sign, whole, num, den } = mixedNumber(f);
  const parts = [];
  if (whole || !num) parts.push(String(whole));
  if (num) parts.push(`${num}/${den}`);
  return (sign < 0 ? '−' : '') + parts.join(' ');
}

// The smallest marks (2, 4 or 8) that put every value on a mark
export function stepFor(values) {
  let step = 2;
  for (const [n, d] of values.map(simplify)) step = lcm(step, d);
  return step;
}

// The X's stacked on each value, smallest value first: [{ value, count }]
export function stacks(values) {
  const map = new Map();
  for (const v of values) {
    const k = key(v);
    if (!map.has(k)) map.set(k, { value: simplify(v), count: 0 });
    map.get(k).count += 1;
  }
  return [...map.values()].sort((a, b) => compare(a.value, b.value));
}

// Everything, counted in steps: 1/4, 1/2 and 1 make 14 eighths
export function total(values, step) {
  return values.reduce((sum, v) => sum + toSteps(v, step), 0);
}

export function sum(values) {
  return values.reduce((s, v) => add(s, v), [0, 1]);
}

// What each gets if it's all shared equally
export function fairShare(values) {
  if (!values.length) return [0, 1];
  const s = sum(values);
  return simplify([s[0], s[1] * values.length]);
}

// The share-out: the X furthest right gives to the X furthest left just
// enough that one of them lands on the fair share, then the next pair, until
// every X is the fair share. The total never changes, and it takes at most
// one move fewer than there are X's. Each move: { from, to, amount,
// fromValue, toValue } (indexes into values, and the values after the move).
// Among equal values, the X plotted last (the top of its stack) moves.
export function shareMoves(values) {
  const N = values.length;
  if (N < 2) return [];
  const D = values.reduce((d, [, den]) => lcm(d, Math.abs(den)), 1);
  const unit = D * N; // everything in units of 1/(D × N), so the fair share is whole
  const cur = values.map(([n, d]) => n * (D / d) * N);
  const f = cur.reduce((a, b) => a + b, 0) / N;
  const frac = (u) => simplify([u, unit]);
  const moves = [];
  for (let guard = 0; guard < N; guard++) {
    let hi = 0;
    let lo = 0;
    cur.forEach((v, i) => {
      if (v >= cur[hi]) hi = i;
      if (v <= cur[lo]) lo = i;
    });
    if (cur[hi] === f && cur[lo] === f) break;
    const amount = Math.min(cur[hi] - f, f - cur[lo]);
    cur[hi] -= amount;
    cur[lo] += amount;
    moves.push({ from: hi, to: lo, amount: frac(amount), fromValue: frac(cur[hi]), toValue: frac(cur[lo]) });
  }
  return moves;
}

// Most minus least
export function spread(values) {
  if (!values.length) return [0, 1];
  const sorted = [...values].sort(compare);
  return sub(sorted.at(-1), sorted[0]);
}

// Where the number line starts and ends: the smallest and largest value,
// rounded out to a whole or a half. At least one whole long.
export function lineRange(values) {
  if (!values.length) return [[0, 1], [2, 1]];
  const sorted = [...values].sort(compare);
  let lo = Math.floor(valueOf(sorted[0]) * 2) / 2;
  let hi = Math.ceil(valueOf(sorted.at(-1)) * 2) / 2;
  if (hi === valueOf(sorted.at(-1)) && hi - lo < 1) hi += 0.5;
  if (hi - lo < 1) {
    hi = lo + 1;
  }
  return [simplify([lo * 2, 2]), simplify([hi * 2, 2])];
}

// Data a teacher types in: "1/2, 3/4, 3/4, 1 1/4". Commas, semicolons or new
// lines separate the values; without them, spaces do, and a whole number
// followed by a fraction under 1 is one mixed number ("1 1/4"). Also takes
// "1-1/4", "1½" and decimals that are halves, quarters or eighths (0.375).
// Returns { values } or { error }, the error short enough for under the box.
const VULGAR = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
const MARK_DENS = [1, 2, 4, 8];

function parseValue(token) {
  const quoted = `“${token}”`;
  if (/^[−-]/.test(token) && token.length > 1) return { error: `${quoted}: use 0 or more` };
  let m;
  if ((m = /^(\d+)$/.exec(token))) return { value: [Number(m[1]), 1] };
  if ((m = /^(\d+)\/(\d+)$/.exec(token)) || (m = /^(\d+)-(\d+)\/(\d+)$/.exec(token))) {
    const [whole, n, d] = m.length === 4 ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, Number(m[1]), Number(m[2])];
    if (d === 0) return { error: `${quoted}: can’t divide by 0` };
    return { value: simplify([whole * d + n, d]) };
  }
  if ((m = /^(\d*)\.(\d+)$/.exec(token))) {
    const eighths = Number(token) * 8;
    if (Math.abs(eighths - Math.round(eighths)) > 1e-9) return { error: `${quoted}: use halves, quarters or eighths` };
    return { value: simplify([Math.round(eighths), 8]) };
  }
  return { error: `${quoted} isn’t a number` };
}

export function parseData(text, { max = LINEPLOT.typedMax, span = LINEPLOT.typedSpan, top = LINEPLOT.typedTop } = {}) {
  let t = String(text ?? '');
  for (const [glyph, plain] of Object.entries(VULGAR)) t = t.replaceAll(glyph, ` ${plain}`);
  t = t.replace(/[\u2044\u2215]/g, '/').replace(/\s*\/\s*/g, '/');
  const values = [];
  for (const chunk of t.split(/[,;\n]+/)) {
    const tokens = chunk.trim().split(/\s+/).filter(Boolean);
    for (let i = 0; i < tokens.length; i++) {
      let token = tokens[i];
      // "1 1/4": a whole number, then a fraction under 1
      const next = /^(\d+)\/(\d+)$/.exec(tokens[i + 1] ?? '');
      if (/^\d+$/.test(token) && next && Number(next[1]) < Number(next[2])) {
        token = `${token}-${tokens[i + 1]}`;
        i += 1;
      }
      const got = parseValue(token);
      if (got.error) return { error: got.error };
      const [, d] = got.value;
      if (!MARK_DENS.includes(d)) return { error: `“${token.replace('-', ' ')}”: use halves, quarters or eighths` };
      if (valueOf(got.value) > top) return { error: `“${token.replace('-', ' ')}”: use numbers up to ${top}` };
      values.push(got.value);
    }
  }
  if (!values.length) return { error: 'Type at least one value' };
  if (values.length > max) return { error: `That’s ${values.length} values; use ${max} or fewer` };
  const sorted = [...values].sort(compare);
  if (valueOf(sorted.at(-1)) - valueOf(sorted[0]) > span) {
    return { error: `${formatFraction(sorted[0])} to ${formatFraction(sorted.at(-1))} is too wide: keep them within ${span}` };
  }
  return { values };
}

// The data as text, ready to edit: "1/4, 1/2, 1 1/4"
export const formatData = (values) => values.map(formatFraction).join(', ');

// Random data for the line plot: 'halves', 'quarters', 'eighths' or 'mixed',
// 6 to 12 values. The fair share always lands on a mark.
export function randomDataSet(difficulty = 'quarters', { rng = Math.random, count } = {}) {
  const step = { halves: 2, quarters: 4, eighths: 8, mixed: 8 }[difficulty] ?? 4;
  const [cMin, cMax] = LINEPLOT.count;
  const int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const N = count ?? int(cMin, cMax);
  const lo = 1;                              // the smallest value: one mark
  const hi = step === 2 ? 3 * step : 2 * step; // the largest: 3 (halves) or 2 wholes
  // One value in steps. Mixed draws halves, quarters and eighths alike.
  const draw = () => {
    if (difficulty === 'mixed') {
      const d = [2, 4, 8][int(0, 2)];
      const k = int(1, 2 * d);
      return k * (step / d);
    }
    if (difficulty === 'eighths' && rng() < 0.6) return 2 * int(0, hi / 2 - 1) + 1; // odd eighths, mostly
    return int(lo, hi);
  };
  for (let tries = 0; tries < 500; tries++) {
    const f = int(lo + 1, hi - 1);
    const steps = Array.from({ length: N - 1 }, draw);
    const last = N * f - steps.reduce((a, b) => a + b, 0);
    if (last < lo || last > hi) continue;
    steps.push(last);
    const spreadSteps = Math.max(...steps) - Math.min(...steps);
    if (spreadSteps < 2) continue;
    const values = steps.map((k) => fromSteps(k, step));
    // Quarters and eighths need at least one value that is truly a quarter or an eighth
    if (step > 2 && difficulty !== 'mixed' && stepFor(values) < step) continue;
    // Shuffle, so the strip isn't sorted
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    return { values, step };
  }
  return { values: [[1, 4], [1, 2], [1, 2], [1, 2], [3, 4], [3, 4], [3, 4], [1, 1]], step: 8 };
}
