import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPoint, formatNumber, samePoint, parseNumber, walkTimeline, gridAxes, axisValues, randomPoint, randomPointOn,
  patternTerms, pairsFrom, relationship, randomRules, sameAxes, fitAxis, findPoints, checkPoint, workText, onALine,
  missingProblem, randomFindRule, quadrantOf, snap, ordinal,
} from '../js/math.js';
import { WALK, GRID_NAMES, SPEEDS, RANDOM_TERM_MAX } from '../js/config.js';

// A repeatable random number generator, so a failing test fails every time
function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

test('points read "(3, 5)", and order matters', () => {
  assert.equal(formatPoint(3, 5), '(3, 5)');
  assert.equal(formatPoint([12, 0]), '(12, 0)');
  assert.equal(formatPoint(-3, 5), '(−3, 5)');
  assert.equal(samePoint([3, 5], [5, 3]), false);
  assert.equal(samePoint([3, 5], [3, 5]), true);
  assert.equal(samePoint({ x: 3, y: 5 }, [3, 5]), true);
});

test('numbers have commas and a true minus sign', () => {
  assert.equal(formatNumber(1234), '1,234');
  assert.equal(formatNumber(-7), '−7');
  assert.equal(formatNumber(-0), '0');
  assert.equal(formatNumber(0), '0');
});

test('typed numbers', () => {
  assert.equal(parseNumber(' 7 ', 0, 10), 7);
  assert.equal(parseNumber('−3', -10, 10), -3);
  assert.equal(parseNumber('-3', 0, 10), null);
  assert.equal(parseNumber('3.5', 0, 10), null);
  assert.equal(parseNumber('abc', 0, 10), null);
  assert.equal(parseNumber('1,000', 0, 1000), 1000);
});

test('grid sizes: first quadrant and four', () => {
  assert.deepEqual(gridAxes('10').x, { min: 0, max: 10, line: 1, label: 1 });
  assert.deepEqual(gridAxes('10', 4).x, { min: -10, max: 10, line: 1, label: 2 });
  assert.deepEqual(axisValues({ min: 0, max: 50, line: 5 }), [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
  assert.equal(axisValues(gridAxes('20', 4).x).length, 41);
  assert.equal(snap(7, gridAxes('50').x), 5);
  assert.equal(snap(-120, gridAxes('100', 4).x), -100);
  assert.equal(quadrantOf(-3, 5), 2);
  assert.equal(quadrantOf(-3, -5), 3);
  assert.equal(quadrantOf(3, -5), 4);
  assert.equal(quadrantOf(0, 5), 0);
  assert.equal(ordinal(1), '1st');
  assert.equal(ordinal(5), '5th');
  assert.equal(ordinal(12), '12th');
});

test('the walk goes over, then up, one grid line at a time', () => {
  const t = walkTimeline(3, 5, gridAxes('10'));
  assert.deepEqual(t.steps.map((s) => `${s.axis}${s.to}`), ['x1', 'x2', 'x3', 'y1', 'y2', 'y3', 'y4', 'y5']);
  for (let i = 1; i < t.steps.length; i++) assert.ok(t.steps[i].t0 >= t.steps[i - 1].t1 - 1e-9);
  assert.ok(t.total <= WALK.maxSeconds + 1e-9);
  // A grid that counts by 5 steps 5, 10, 15
  assert.deepEqual(walkTimeline(15, 0, gridAxes('50')).steps.map((s) => s.to), [5, 10, 15]);
  // Points on an axis walk one way only
  assert.ok(walkTimeline(4, 0, gridAxes('10')).steps.every((s) => s.axis === 'x'));
  assert.ok(walkTimeline(0, 6, gridAxes('10')).steps.every((s) => s.axis === 'y'));
  // Left and down in four quadrants
  assert.deepEqual(walkTimeline(-3, -2, gridAxes('10', 4)).steps.map((s) => s.to), [-1, -2, -3, -1, -2]);
  // Between lines (Patterns' Fit scale): ends exactly on the point
  assert.deepEqual(walkTimeline(7, 0, { x: { line: 5 }, y: { line: 5 } }).steps.map((s) => s.to), [5, 7]);
});

test('no walk takes more than about 4 s at Normal speed', () => {
  for (const size of GRID_NAMES) {
    for (const q of [1, 4]) {
      const axes = gridAxes(size, q);
      for (const [x, y] of [[axes.x.max, axes.y.max], [axes.x.min, axes.y.min], [axes.x.max, 0]]) {
        assert.ok(walkTimeline(x, y, axes).total <= WALK.maxSeconds + 1e-9, `${size} ${q}: (${x}, ${y})`);
      }
    }
  }
  const slow = walkTimeline(3, 5, gridAxes('10'), SPEEDS.slow).total;
  const normal = walkTimeline(3, 5, gridAxes('10')).total;
  assert.ok(Math.abs(slow - 2 * normal) < 1e-9);
  // Missing's reveal walks the known way quickly
  const quick = walkTimeline(8, 3, gridAxes('10'), 1, { quick: 'x' });
  assert.ok(quick.steps[0].t1 - quick.steps[0].t0 < quick.steps.at(-1).t1 - quick.steps.at(-1).t0);
});

test('random points: about 1 in 5 on an axis, and on the grid lines', () => {
  const rng = seeded(7);
  let onAxis = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const { point: [x, y], grid } = randomPoint('mixed', { rng });
    const axes = gridAxes(grid);
    assert.ok(x >= 0 && y >= 0 && x <= axes.x.max && y <= axes.y.max);
    if (grid === '20') assert.ok(x % 2 === 0 && y % 2 === 0);
    if (grid === '50') assert.ok(x % 5 === 0 && y % 5 === 0);
    if (x === 0 || y === 0) onAxis += 1;
  }
  const share = onAxis / N;
  assert.ok(share > 0.15 && share < 0.25, `share on an axis: ${share}`);
  // Four quadrants: negative numbers too
  const neg = Array.from({ length: 200 }, () => randomPoint('ten', { quadrants: 4, rng }).point).filter(([x, y]) => x < 0 || y < 0);
  assert.ok(neg.length > 50);
  // A new point is never the same as the last one
  const axes = gridAxes('10');
  let last = [3, 5];
  for (let i = 0; i < 200; i++) {
    const next = randomPointOn(axes, { rng, avoid: last });
    assert.equal(samePoint(next, last), false);
    last = next;
  }
});

test('patterns: terms and pairs', () => {
  assert.deepEqual(patternTerms(0, 3, 6), [0, 3, 6, 9, 12, 15]);
  assert.deepEqual(pairsFrom([0, 3], [0, 6]), [[0, 0], [3, 6]]);
});

test('relationship: times, plus, steps (and divide)', () => {
  const rel = (a, b, n = 6) => relationship(patternTerms(a[0], a[1], n), patternTerms(b[0], b[1], n));
  assert.deepEqual(rel([0, 3], [0, 6]), { kind: 'times', k: 2 });
  assert.deepEqual(rel([0, 2], [5, 2]), { kind: 'plus', k: 5 });
  assert.deepEqual(rel([1, 2], [0, 3]), { kind: 'steps', a: 2, b: 3 });
  assert.deepEqual(rel([0, 2], [0, 1]), { kind: 'divide', k: 2 });
  assert.deepEqual(rel([5, 2], [0, 2]), { kind: 'plus', k: -5 });
});

test('random rules match their kind and stay at 60 or under', () => {
  const rng = seeded(3);
  for (const kind of ['times', 'plus', 'steps', 'any']) {
    for (let i = 0; i < 300; i++) {
      const count = 3 + (i % 8);
      const { a, b } = randomRules(kind, count, { rng });
      const A = patternTerms(a.start, a.add, count);
      const B = patternTerms(b.start, b.add, count);
      assert.ok(Math.max(...A, ...B) <= RANDOM_TERM_MAX, `${kind} ${JSON.stringify({ a, b })}`);
      assert.ok(a.add >= 1 && a.add <= 20 && b.add >= 1 && b.add <= 20);
      assert.ok(a.start >= 0 && a.start <= 20 && b.start >= 0 && b.start <= 20);
      const r = relationship(A, B);
      if (kind === 'times') assert.equal(r.kind, 'times');
      if (kind === 'plus') assert.equal(r.kind, 'plus');
      if (kind === 'steps') assert.equal(r.kind, 'steps');
    }
  }
});

test('Same and Fit scales', () => {
  assert.equal(fitAxis(30, 6).label, 6);
  assert.equal(fitAxis(30, 6).max, 30);
  assert.equal(fitAxis(80, 8).label, 8);
  // Too few numbers counting by the add: 1, 2, 5 or 10 instead
  assert.equal(fitAxis(5, 3).label, 1);
  const same = sameAxes(15, 30);
  assert.deepEqual(same.x, same.y);
  assert.ok(same.x.max >= 30);
  for (const L of [1, 9, 11, 25, 60, 99, 200, 1000]) {
    const axis = sameAxes(L, 0).x;
    assert.ok(axis.max >= L);
    assert.ok(axis.max / axis.label <= 12, `at most 12 numbers for ${L}`);
    assert.ok(axis.max / axis.line <= 43, `fine lines at least 18 px apart for ${L}`);
  }
});

test('Find: every point that fits', () => {
  const ten = gridAxes('10');
  assert.equal(findPoints('sum', 7, ten).length, 8);
  assert.equal(findPoints('more', 2, ten).length, 9);
  assert.equal(findPoints('times', 2, ten).length, 6);
  assert.deepEqual(findPoints('product', 12, ten), [[2, 6], [3, 4], [4, 3], [6, 2]]);
  assert.equal(findPoints('product', 12, gridAxes('12')).length, 6);
  assert.equal(findPoints('xis', 4, ten).length, 11);
  assert.equal(findPoints('match', null, ten).length, 11);
  // Sorted by x
  assert.deepEqual(findPoints('sum', 7, ten)[0], [0, 7]);
  // Four quadrants
  const four = gridAxes('10', 4);
  assert.equal(findPoints('quadrant', [2, 3], four).length, 9);
  assert.ok(findPoints('quadrant', [2, 3], four).every(([x, y]) => x < 0 && y > 0));
  assert.deepEqual(findPoints('reflect', [3, 5], four), [[-3, -5], [-3, 5], [3, -5], [3, 5]]);
  assert.equal(findPoints('product', 12, four).length, 8);
});

test('Find: checking a point gives the working', () => {
  const right = checkPoint('sum', 7, [2, 5]);
  assert.equal(right.ok, true);
  assert.equal(workText(right.work), '2 + 5 = 7');
  const wrong = checkPoint('sum', 7, [2, 6]);
  assert.equal(wrong.ok, false);
  assert.equal(`${workText(wrong.work)}, not ${workText(wrong.not)}`, '2 + 6 = 8, not 7');
  assert.equal(workText(checkPoint('product', 12, [2, 5]).work), '2 × 5 = 10');
  assert.equal(checkPoint('times', 2, [3, 6]).ok, true);
  assert.equal(workText(checkPoint('more', 2, [2, 5]).work), '2 + 2 = 4');
  assert.equal(checkPoint('quadrant', [2, 3], [-1, 2]).ok, true);
  assert.equal(workText(checkPoint('quadrant', [2, 3], [1, 2]).work), 'In quadrant I');
  assert.equal(workText(checkPoint('reflect', [3, 5], [-3, 5]).work), 'Flip over the y-axis');
  assert.equal(checkPoint('reflect', [3, 5], [5, 3]).ok, false);
});

test('Find: a line through the points', () => {
  assert.equal(onALine(findPoints('sum', 7, gridAxes('10'))), true);
  assert.equal(onALine(findPoints('times', 2, gridAxes('10'))), true);
  assert.equal(onALine(findPoints('product', 12, gridAxes('10'))), false);
  assert.equal(onALine([[1, 1]]), false);
});

test('Find: random rules have 4 to 11 points', () => {
  const rng = seeded(11);
  for (const q of [1, 4]) {
    for (const size of GRID_NAMES) {
      const axes = gridAxes(size, q);
      for (let i = 0; i < 40; i++) {
        const { rule, n } = randomFindRule(axes, { quadrants: q, rng });
        const count = findPoints(rule, n, axes).length;
        assert.ok(count >= 4 && count <= 11, `${size} ${q} ${rule} ${JSON.stringify(n)}: ${count}`);
      }
    }
  }
});

test('Missing: coordinate and term problems', () => {
  const rng = seeded(5);
  for (let i = 0; i < 200; i++) {
    const c = missingProblem('coordinate', 'y', 'mixed', { rng });
    assert.equal(c.missing, 'y');
    assert.ok(c.point[0] !== 0 && c.point[1] !== 0);
    const t = missingProblem('term', 'random', 'ten', { rng });
    assert.ok(t.index >= 2 && t.index < t.count);
    assert.ok(['a', 'b'].includes(t.missing));
  }
});
