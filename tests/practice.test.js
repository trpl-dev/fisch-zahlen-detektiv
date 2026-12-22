import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failRate, makeSequence } from '../js/practice.js';

const seeded = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const count = (sequence, digit) => sequence.filter(d => d === digit).length;

test('failRate: anything but proper writing counts', () => {
  assert.equal(failRate(), 0);
  assert.equal(failRate(['proper', 'proper']), 0);
  assert.equal(failRate(['proper', 'mirror', 'shape', 'unclear']), .75);
});

test('without history every digit comes up equally often', () => {
  const sequence = makeSequence([5, 6], {}, 10, seeded(1));
  assert.equal(sequence.length, 10);
  assert.deepEqual([count(sequence, 5), count(sequence, 6)], [5, 5]);
});

test('a digit that goes badly comes up more often, the other one still appears', () => {
  const recent = { 5: Array(10).fill('proper'), 6: Array(10).fill('mirror') };
  const sequence = makeSequence([5, 6], recent, 10, seeded(2));
  assert.equal(sequence.length, 10);
  assert.ok(count(sequence, 6) >= 7, `6 came up ${count(sequence, 6)} times`);
  assert.ok(count(sequence, 5) >= 3);
});

test('always the asked number of rounds and every chosen digit', () => {
  for (let n = 1; n <= 10; n++) {
    const digits = Array.from({ length: n }, (_, i) => i);
    const recent = Object.fromEntries(digits.map(d => [d, d % 2 ? ['mirror', 'wrong'] : ['proper']]));
    const sequence = makeSequence(digits, recent, 10, seeded(n));
    assert.equal(sequence.length, 10);
    for (const d of digits) assert.ok(count(sequence, d) >= 1, `${d} is missing with ${n} digits`);
  }
});

test('the order is shuffled', () => {
  const a = makeSequence([5, 6], {}, 10, seeded(3)).join('');
  const b = makeSequence([5, 6], {}, 10, seeded(4)).join('');
  assert.notEqual(a, b);
});

test('the same digit comes at most three times in a row', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const sequence = makeSequence([5, 6], {}, 10, seeded(seed)).join('');
    assert.doesNotMatch(sequence, /(\d)\1{3}/, `seed ${seed}`);
  }
  // one digit only: there is no other way
  assert.equal(makeSequence([5], {}, 10, seeded(1)).length, 10);
});
