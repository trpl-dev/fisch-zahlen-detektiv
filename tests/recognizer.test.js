import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAW_TEMPLATES, recognize, resample, normalize } from '../js/recognizer.js';

// Helpers: turn unit-box template strokes into "handwriting" in pad pixels.
const toPad = (strokes, { x = 110, y = 40, w = 130, h = 200 } = {}) =>
  strokes.map(s => s.map(p => [x + p[0] * w, y + p[1] * h]));
const mirror = strokes => strokes.map(s => s.map(p => [1 - p[0], p[1]]));
const reverse = stroke => [...stroke].reverse();
// Deterministic wobble, like a slightly shaky hand.
const wobble = (strokes, amount = 3) =>
  strokes.map(s => resample(s, 40).map((p, i) => [p[0] + Math.sin(i * 1.7) * amount, p[1] + Math.cos(i * 2.3) * amount]));
const circle = (cx, cy, rx, ry, n = 40) =>
  Array.from({ length: n + 1 }, (_, i) => [cx + rx * Math.cos(i / n * 2 * Math.PI), cy + ry * Math.sin(i / n * 2 * Math.PI)]);

for (const digit of [5, 6]) {
  test(`${digit}: taught stroke order is a proper ${digit}`, () => {
    const r = recognize(toPad(RAW_TEMPLATES[digit]));
    assert.equal(r.kind, 'digit');
    assert.equal(r.digit, digit);
    assert.equal(r.proper, true);
  });

  test(`${digit}: shaky handwriting is still a proper ${digit}`, () => {
    const r = recognize(wobble(toPad(RAW_TEMPLATES[digit])));
    assert.deepEqual([r.kind, r.digit, r.proper], ['digit', digit, true]);
  });

  test(`${digit}: size and position on the pad do not matter`, () => {
    for (const box of [{ x: 5, y: 5, w: 60, h: 90 }, { x: 150, y: 20, w: 200, h: 250 }, { x: 40, y: 100, w: 90, h: 170 }]) {
      const r = recognize(toPad(RAW_TEMPLATES[digit], box));
      assert.deepEqual([r.kind, r.digit, r.proper], ['digit', digit, true]);
    }
  });

  test(`${digit}: mirrored digit is reported as mirror`, () => {
    const r = recognize(toPad(mirror(RAW_TEMPLATES[digit])));
    assert.equal(r.kind, 'mirror');
    assert.equal(r.digit, digit);
  });
}

test('6: written from the belly outwards has the right shape but is not proper', () => {
  const r = recognize(toPad([reverse(RAW_TEMPLATES[6][0])]));
  assert.deepEqual([r.kind, r.digit, r.proper], ['digit', 6, false]);
});

test('5: bar first is not proper', () => {
  const [main, bar] = RAW_TEMPLATES[5];
  const r = recognize(toPad([bar, main]));
  assert.deepEqual([r.kind, r.digit, r.proper], ['digit', 5, false]);
});

test('5: bar from right to left is not proper', () => {
  const [main, bar] = RAW_TEMPLATES[5];
  const r = recognize(toPad([main, reverse(bar)]));
  assert.deepEqual([r.kind, r.digit, r.proper], ['digit', 5, false]);
});

test('5: written in a single stroke is not proper', () => {
  const [main, bar] = RAW_TEMPLATES[5];
  const r = recognize(toPad([[...reverse(bar), ...main]]));
  assert.deepEqual([r.kind, r.digit, r.proper], ['digit', 5, false]);
});

test('nothing, dots and tiny scribbles are "small"', () => {
  assert.equal(recognize([]).kind, 'small');
  assert.equal(recognize([[[100, 100]]]).kind, 'small');
  assert.equal(recognize([[[100, 100], [103, 102]]]).kind, 'small');
  assert.equal(recognize(toPad(RAW_TEMPLATES[5], { w: 12, h: 20 })).kind, 'small');
});

test('flat and thin lines are "small"', () => {
  assert.equal(recognize([[[20, 100], [300, 104]]]).kind, 'small');
  assert.equal(recognize([[[100, 20], [103, 250]]]).kind, 'small');
});

test('other shapes are not accepted as a digit', () => {
  const shapes = {
    cross: [[[100, 40], [240, 240]], [[240, 40], [100, 240]]],
    seven: [[[100, 40], [240, 40], [150, 240]]],
    one: [[[130, 100], [200, 40], [200, 240]]],
    two: [[[110, 90], [150, 45], [210, 50], [235, 100], [110, 240], [240, 240]]],
  };
  for (const [name, strokes] of Object.entries(shapes)) {
    assert.notEqual(recognize(strokes).kind, 'digit', name);
  }
});

// Known weakness (see ROADMAP.md): with only two templates, round shapes are close
// enough to the 5. Remove `todo` once the recognizer rejects them.
test('0, 3 and S are not accepted as a 5', { todo: true }, () => {
  const shapes = {
    zero: [circle(180, 140, 60, 100)],
    three: [[...circle(170, 90, 50, 50, 20, -Math.PI).slice(0, 16), ...circle(170, 190, 60, 50, 20, -Math.PI / 2).slice(0, 14)]],
    S: [[[230, 60], [170, 40], [120, 80], [170, 135], [230, 180], [180, 240], [110, 220]]],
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

test('resample returns evenly spaced points including both ends', () => {
  assert.deepEqual(resample([[0, 0], [10, 0]], 5), [[0, 0], [2.5, 0], [5, 0], [7.5, 0], [10, 0]]);
});
