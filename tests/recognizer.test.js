import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DIGIT_VARIANTS, DIGITS, taughtVariant } from '../js/templates.js';
import { recognize, realStrokes, resample, normalize } from '../js/recognizer.js';

// Helpers: turn template strokes into "handwriting" in pad pixels.
const toPad = (strokes, { x = 110, y = 40, h = 200 } = {}) =>
  strokes.map(s => s.map(p => [x + p[0] * h, y + p[1] * h]));
const taught = digit => realStrokes(taughtVariant(digit));
const mirror = strokes => strokes.map(s => s.map(p => [.62 - p[0], p[1]]));
const reverse = stroke => [...stroke].reverse();
// Deterministic wobble, like a slightly shaky hand.
const wobble = (strokes, amount = 3) =>
  strokes.map(s => resample(s, 40).map((p, i) => [p[0] + Math.sin(i * 1.7) * amount, p[1] + Math.cos(i * 2.3) * amount]));
const summary = r => [r.kind, r.digit, r.proper];

for (const digit of DIGITS) {
  test(`${digit}: every way of writing it is recognized`, () => {
    for (const variant of DIGIT_VARIANTS[digit]) {
      const r = recognize(toPad(realStrokes(variant)));
      assert.deepEqual([r.kind, r.digit], ['digit', digit]);
      if (variant.taught !== false) assert.equal(r.proper, true);
    }
  });
}

// The digits the game asks for get the full treatment.
for (const digit of [5, 6]) {
  test(`${digit}: shaky handwriting is still a proper ${digit}`, () => {
    assert.deepEqual(summary(recognize(wobble(toPad(taught(digit))))), ['digit', digit, true]);
  });

  test(`${digit}: size and position on the pad do not matter`, () => {
    for (const box of [{ x: 5, y: 5, h: 90 }, { x: 150, y: 20, h: 250 }, { x: 40, y: 100, h: 170 }]) {
      assert.deepEqual(summary(recognize(toPad(taught(digit), box))), ['digit', digit, true]);
    }
  });

  test(`${digit}: narrow and wide handwriting is fine`, () => {
    for (const stretch of [.7, 1.4]) {
      const strokes = toPad(taught(digit)).map(s => s.map(p => [p[0] * stretch, p[1]]));
      assert.deepEqual(summary(recognize(strokes)), ['digit', digit, true]);
    }
  });

  test(`${digit}: mirrored digit is reported as mirror`, () => {
    const r = recognize(toPad(mirror(taught(digit))), digit);
    assert.deepEqual(summary(r), ['mirror', digit, false]);
  });

  test(`${digit}: no other digit passes as a ${digit}`, () => {
    for (const other of DIGITS.filter(d => d !== digit)) {
      for (const variant of DIGIT_VARIANTS[other]) {
        const r = recognize(wobble(toPad(realStrokes(variant))), digit);
        assert.ok(!(r.kind === 'digit' && r.digit === digit), `${other} was accepted as ${digit}`);
      }
    }
  });
}

test('6: written from the belly outwards has the right shape but is not proper', () => {
  assert.deepEqual(summary(recognize(toPad([reverse(taught(6)[0])]))), ['digit', 6, false]);
});

test('5: bar first is not proper', () => {
  const [main, bar] = taught(5);
  assert.deepEqual(summary(recognize(toPad([bar, main]))), ['digit', 5, false]);
});

test('5: bar from right to left is not proper', () => {
  const [main, bar] = taught(5);
  assert.deepEqual(summary(recognize(toPad([main, reverse(bar)]))), ['digit', 5, false]);
});

test('5: written in a single stroke is not proper', () => {
  const [main, bar] = taught(5);
  assert.deepEqual(summary(recognize(toPad([[...reverse(bar), ...main]]))), ['digit', 5, false]);
});

test('0: clockwise is not proper', () => {
  assert.deepEqual(summary(recognize(toPad([reverse(taught(0)[0])]))), ['digit', 0, false]);
});

test('the expected digit never turns a mirrored digit into a correct one', () => {
  assert.equal(recognize(toPad(mirror(taught(5))), 5).kind, 'mirror');
  assert.equal(recognize(toPad(mirror(taught(6))), 6).kind, 'mirror');
});

test('nothing, dots and tiny scribbles are "small"', () => {
  assert.equal(recognize([]).kind, 'small');
  assert.equal(recognize([[[100, 100]]]).kind, 'small');
  assert.equal(recognize([[[100, 100], [103, 102]]]).kind, 'small');
  assert.equal(recognize(toPad(taught(5), { h: 20 })).kind, 'small');
});

test('a flat line is "small"', () => {
  assert.equal(recognize([[[20, 100], [300, 104]]]).kind, 'small');
});

test('scribbles are not accepted as a digit', () => {
  const shapes = {
    cross: [[[100, 40], [240, 240]], [[240, 40], [100, 240]]],
    zigzag: [[[100, 40], [240, 90], [100, 140], [240, 190], [100, 240]]],
    square: [[[100, 40], [240, 40], [240, 240], [100, 240], [100, 40]], [[100, 140], [240, 140]]],
  };
  for (const [name, strokes] of Object.entries(shapes)) {
    assert.notEqual(recognize(strokes).kind, 'digit', name);
  }
});

test('normalize maps the bounding box to the unit box', () => {
  const { s, w, h } = normalize([[[10, 20], [30, 60]], [[20, 40]]]);
  assert.deepEqual([w, h], [20, 40]);
  assert.deepEqual(s, [[[0, 0], [1, 1]], [[.5, .5]]]);
});

test('normalize keeps a thin drawing thin and centred', () => {
  const { s } = normalize([[[50, 0], [50, 100]]]);
  assert.deepEqual(s, [[[.5, 0], [.5, 1]]]);
});

test('resample returns evenly spaced points including both ends', () => {
  assert.deepEqual(resample([[0, 0], [10, 0]], 5), [[0, 0], [2.5, 0], [5, 0], [7.5, 0], [10, 0]]);
});

// Real handwriting recorded with ?record (see CLAUDE.md). Each file is a list of
// { expected, label?, strokes }; `label` overrides what the sample really shows,
// e.g. "mirror" or another digit, when the child did not write the expected digit.
const fixtures = new URL('./fixtures/', import.meta.url);
for (const file of readdirSync(fixtures).filter(name => name.endsWith('.json'))) {
  test(`recorded handwriting: ${file}`, () => {
    const samples = JSON.parse(readFileSync(new URL(file, fixtures), 'utf8'));
    samples.forEach((sample, i) => {
      const r = recognize(sample.strokes, sample.expected);
      const label = sample.label ?? sample.expected;
      const got = r.kind === 'digit' ? r.digit : r.kind;
      assert.equal(got, label, `sample ${i} in ${file}`);
    });
  });
}
