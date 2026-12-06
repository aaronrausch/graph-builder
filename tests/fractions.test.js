import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  simplify, toSteps, fromSteps, mixedNumber, formatFraction, stacks, total, fairShare, shareMoves, randomDataSet,
  sum, same, spread, lineRange, stepFor, parseData, formatData,
} from '../js/fractions.js';
// A repeatable random number generator, so a failing test fails every time
import { seeded } from '../js/math.js';

const BEAKERS = [[1, 4], [1, 2], [1, 2], [1, 2], [3, 4], [3, 4], [3, 4], [1, 1]];

test('simplify, steps and mixed numbers', () => {
  assert.deepEqual(simplify([6, 8]), [3, 4]);
  assert.equal(toSteps([3, 4], 8), 6);
  assert.deepEqual(fromSteps(6, 8), [3, 4]);
  assert.deepEqual(mixedNumber([11, 8]), { sign: 1, whole: 1, num: 3, den: 8 });
  assert.equal(formatFraction([11, 8]), '1 3/8');
  assert.equal(formatFraction([2, 1]), '2');
  assert.equal(formatFraction([3, 8]), '3/8');
  assert.equal(formatFraction([0, 8]), '0');
  assert.equal(stepFor([[1, 2], [3, 4]]), 4);
});

test('the beaker example: 40 eighths shared by 8 is 5/8', () => {
  assert.equal(total(BEAKERS, 8), 40);
  assert.deepEqual(fairShare(BEAKERS), [5, 8]);
  assert.deepEqual(stacks(BEAKERS).map((s) => [formatFraction(s.value), s.count]),
    [['1/4', 1], ['1/2', 3], ['3/4', 3], ['1', 1]]);
});

test('the share-out takes 4 moves, keeps the total, and ends at 5/8', () => {
  const moves = shareMoves(BEAKERS);
  assert.equal(moves.length, 4);
  // The 1 gives 3/8 to the 1/4, then each 3/4 gives 1/8 to a 1/2
  assert.deepEqual(moves[0].amount, [3, 8]);
  assert.equal(BEAKERS[moves[0].from][0], 1);
  assert.deepEqual(BEAKERS[moves[0].to], [1, 4]);
  for (const m of moves.slice(1)) {
    assert.deepEqual(m.amount, [1, 8]);
    assert.deepEqual(BEAKERS[m.from], [3, 4]);
    assert.deepEqual(BEAKERS[m.to], [1, 2]);
  }
  const values = BEAKERS.map((v) => [...v]);
  const start = sum(values);
  for (const m of moves) {
    values[m.from] = m.fromValue;
    values[m.to] = m.toValue;
    assert.ok(same(sum(values), start));
  }
  assert.ok(values.every((v) => same(v, [5, 8])));
});

test('random data sets: 6 to 12 values, a fair share on a mark, and a short share-out', () => {
  const rng = seeded(9);
  for (const difficulty of ['halves', 'quarters', 'eighths', 'mixed']) {
    for (let i = 0; i < 300; i++) {
      const { values, step } = randomDataSet(difficulty, { rng });
      assert.ok(values.length >= 6 && values.length <= 12);
      assert.ok(values.every(([n, d]) => n > 0 && step % d === 0));
      const f = fairShare(values);
      assert.ok(Number.isInteger(toSteps(f, step)), `fair share ${formatFraction(f)} on a mark of ${step}`);
      const moves = shareMoves(values);
      assert.ok(moves.length <= values.length - 1);
      const after = values.map((v) => [...v]);
      for (const m of moves) {
        after[m.from] = m.fromValue;
        after[m.to] = m.toValue;
      }
      assert.ok(after.every((v) => same(v, f)));
    }
  }
});

test('most minus least, and the line', () => {
  assert.deepEqual(spread(BEAKERS), [3, 4]);
  assert.deepEqual(lineRange(BEAKERS), [[0, 1], [1, 1]]);
  assert.deepEqual(lineRange([[5, 8], [11, 8]]), [[1, 2], [3, 2]]);
});

test('typed-in data', () => {
  const got = (text) => parseData(text).values;
  const err = (text) => parseData(text).error;
  // commas, spaces, new lines; mixed numbers three ways; decimals that are eighths
  assert.deepEqual(got('1/2, 3/4,1'), [[1, 2], [3, 4], [1, 1]]);
  assert.deepEqual(got('1/2 3/4 1 1/4'), [[1, 2], [3, 4], [5, 4]]);
  assert.deepEqual(got('1 1/4\n1-1/4; 1¼'), [[5, 4], [5, 4], [5, 4]]);
  assert.deepEqual(got('½ ¾ ⅜'), [[1, 2], [3, 4], [3, 8]]);
  assert.deepEqual(got('0.5, .375, 2.25, 0'), [[1, 2], [3, 8], [9, 4], [0, 1]]);
  assert.deepEqual(got('2/4, 4/8, 6 / 8'), [[1, 2], [1, 2], [3, 4]]);
  assert.deepEqual(got('3 5/4'), [[3, 1], [5, 4]]); // not a mixed number: 5/4 is over 1
  assert.deepEqual(got(' 1/2, , 1/2 ,'), [[1, 2], [1, 2]]);
  // what it says when it can't
  assert.equal(err(''), 'Type at least one value');
  assert.equal(err('1/2, abc'), '“abc” isn’t a number');
  assert.equal(err('1/3'), '“1/3”: use halves, quarters or eighths');
  assert.equal(err('0.3'), '“0.3”: use halves, quarters or eighths');
  assert.equal(err('1 1/3'), '“1 1/3”: use halves, quarters or eighths');
  assert.equal(err('-1/2'), '“-1/2”: use 0 or more');
  assert.equal(err('1/0'), '“1/0”: can’t divide by 0');
  assert.equal(err('101'), '“101”: use numbers up to 100');
  assert.equal(err('1/2, 6'), '1/2 to 6 is too wide: keep them within 5');
  assert.equal(err(Array(31).fill('1').join(',')), 'That’s 31 values; use 30 or fewer');
  assert.equal(got(Array(30).fill('1/8').join(',')).length, 30);
  assert.deepEqual(got('95, 100'), [[95, 1], [100, 1]]);
  // and back to text, ready to edit
  assert.equal(formatData(got('1/2 1 3/8 2')), '1/2, 1 3/8, 2');
  assert.deepEqual(got(formatData(BEAKERS)), BEAKERS);
});
