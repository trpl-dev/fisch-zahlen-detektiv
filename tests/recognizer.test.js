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

test('shapes that are no digit are not accepted', () => {
  const shapes = {
    cross: [[[100, 40], [240, 240]], [[240, 40], [100, 240]]],
    plus: [[[170, 40], [170, 240]], [[90, 140], [250, 140]]],
    tick: [[[100, 150], [140, 240], [240, 40]]],
    circle: [Array.from({ length: 41 }, (_, i) => [170 + 60 * Math.cos(i / 40 * 2 * Math.PI), 140 + 100 * Math.sin(i / 40 * 2 * Math.PI)])],
  };
  for (const [name, strokes] of Object.entries(shapes)) {
    for (const expected of [5, 6]) {
      const r = recognize(strokes, expected);
      assert.ok(!(r.digit === expected), `${name} was accepted as ${r.kind} ${expected}`);
    }
  }
});

// Handwriting differs from child to child. Every style the recognizer knows must
// pass when slanted, squeezed or stretched - and must never be called mirrored.
const slant = (strokes, shear, stretch) => strokes.map(s => s.map(p => [(p[0] + shear * (p[1] - .5)) * stretch, p[1]]));
for (const digit of [5, 6]) {
  test(`${digit}: every handwriting style is accepted, also slanted, narrow or wide`, () => {
    DIGIT_VARIANTS[digit].forEach((variant, i) => {
      for (const shear of [-.2, 0, .2]) {
        for (const stretch of [.75, 1, 1.3]) {
          const r = recognize(toPad(slant(realStrokes(variant), shear, stretch)), digit);
          assert.deepEqual(summary(r), ['digit', digit, true], `style ${i}, shear ${shear}, stretch ${stretch}`);
        }
      }
    });
  });

  test(`${digit}: every handwriting style is caught when mirrored`, () => {
    DIGIT_VARIANTS[digit].forEach((variant, i) => {
      const r = recognize(toPad(mirror(realStrokes(variant))), digit);
      assert.equal(r.kind, 'mirror', `style ${i}`);
    });
  });
}

test('5 and 6 are told apart in every handwriting style', () => {
  for (const [written, asked] of [[5, 6], [6, 5]]) {
    DIGIT_VARIANTS[written].forEach((variant, i) => {
      const r = recognize(toPad(realStrokes(variant)), asked);
      assert.deepEqual([r.kind, r.digit], ['digit', written], `${written} in style ${i}`);
    });
  }
});

test('normalize centres the ink and reports the size of the drawing', () => {
  const { s, w, h } = normalize([[[10, 20], [30, 60]]]);
  assert.deepEqual([w, h], [20, 40]);
  const middle = s[0].map((p, i) => (p[i] + s[0][1 - i][i]) / 2);
  assert.ok(Math.abs((s[0][0][0] + s[0][1][0]) / 2 - .5) < 1e-9 && Math.abs((s[0][0][1] + s[0][1][1]) / 2 - .5) < 1e-9, String(middle));
});

test('normalize: a longer bar barely moves the rest of a 5', () => {
  const [main, bar] = taught(5);
  const longBar = [bar[0], [bar[1][0] + .25, bar[1][1]]];
  const a = normalize([main, bar]).s[0];
  const b = normalize([main, longBar]).s[0];
  const shift = Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));
  assert.ok(shift < .12, `main stroke moved by ${shift.toFixed(3)}`);
});

test('normalize keeps a thin drawing thin and centred', () => {
  const { s } = normalize([[[50, 0], [50, 100]]]);
  assert.ok(s[0].every(p => p[0] === .5));
});

test('resample returns evenly spaced points including both ends', () => {
  assert.deepEqual(resample([[0, 0], [10, 0]], 5), [[0, 0], [2.5, 0], [5, 0], [7.5, 0], [10, 0]]);
});

// Real handwriting recorded with ?record (see CLAUDE.md). Each file is a list of
// { expected, label?, strokes }; `label` overrides what the sample really shows,
// e.g. "mirror", another digit, or "rejected" for anything that must not be accepted.
const fixtures = new URL('./fixtures/', import.meta.url);
for (const file of readdirSync(fixtures).filter(name => name.endsWith('.json'))) {
  test(`recorded handwriting: ${file}`, () => {
    const samples = JSON.parse(readFileSync(new URL(file, fixtures), 'utf8'));
    samples.forEach((sample, i) => {
      const r = recognize(sample.strokes, sample.expected);
      const label = sample.label ?? sample.expected;
      const got = r.kind === 'digit' ? r.digit : r.kind;
      if (label === 'rejected') assert.notEqual(got, sample.expected, `sample ${i} in ${file} was accepted`);
      else assert.equal(got, label, `sample ${i} in ${file}`);
      if (sample.proper) assert.ok(r.proper, `sample ${i} in ${file} should count as written in the right order`);
    });
  });
}

// Drawings in pad pixels
const FIVE = [[[110, 40], [105, 120], [150, 112], [190, 140], [195, 190], [160, 230], [100, 222]], [[110, 40], [205, 38]]];
const SMEAR = [[330, 210], [339, 218]];
const OPEN_SIX = [[[190, 30], [150, 70], [120, 130], [108, 190], [130, 235], [170, 240], [200, 210], [190, 170]]];

test('a small smear next to the digit does not matter', () => {
  assert.deepEqual(summary(recognize(FIVE, 5)), ['digit', 5, true]);
  assert.deepEqual(summary(recognize([...FIVE, SMEAR], 5)), ['digit', 5, true]);
  assert.deepEqual(summary(recognize([SMEAR, ...toPad(taught(6))], 6)), ['digit', 6, true]);
});

test('a 5 with a short bar or a short neck is still a proper 5', () => {
  const shortBar = [FIVE[0], [[110, 40], [135, 39]]];
  const shortNeck = [[[110, 40], [106, 82], [150, 76], [190, 110], [195, 175], [160, 230], [100, 222]], FIVE[1]];
  for (const strokes of [shortBar, shortNeck]) assert.deepEqual(summary(recognize(strokes, 5)), ['digit', 5, true]);
});

test('a 5 whose bar hangs apart from the stem is still a proper 5', () => {
  assert.deepEqual(summary(recognize([FIVE[0], [[140, 40], [200, 38]]], 5)), ['digit', 5, true]);
});

test('lifting the pen on the way does not change the stroke order', () => {
  const [body, bar] = FIVE;
  assert.deepEqual(summary(recognize([body.slice(0, 4), body.slice(3), bar], 5)), ['digit', 5, true]);
  // but the bar first is still another order, with or without a lift
  assert.deepEqual(summary(recognize([bar, body], 5)), ['digit', 5, false]);
  assert.deepEqual(summary(recognize([bar, body.slice(0, 4), body.slice(3)], 5)), ['digit', 5, false]);
  const [six] = toPad(taught(6));
  const cut = Math.floor(six.length / 2);
  assert.deepEqual(summary(recognize([six.slice(0, cut), six.slice(cut - 1)], 6)), ['digit', 6, true]);
});

test('a part of the digit added last is no touch-up', () => {
  const circle = [[69, 131], [63, 144], [60, 158], [62, 172], [67, 186], [76, 197], [88, 205], [101, 209], [116, 210], [130, 206], [142, 199], [151, 188], [158, 175], [160, 161], [158, 147], [152, 134], [143, 123], [131, 115], [118, 111], [103, 110], [90, 114], [77, 122], [68, 133], [62, 146], [60, 160]];
  const stem = [[100, 40], [84, 80], [70, 128]];
  assert.deepEqual(summary(recognize([circle, stem], 6)), ['digit', 6, false]);
  assert.deepEqual(summary(recognize([circle, [...stem].reverse()], 6)), ['digit', 6, false]);
  const [body, bar] = FIVE;
  assert.deepEqual(summary(recognize([body.slice(1), bar, body.slice(0, 2)], 5)), ['digit', 5, false]);
  // going over the bar again is one
  assert.deepEqual(summary(recognize([body, bar, bar.map(([x, y]) => [x - 5, y + 4])], 5)), ['digit', 5, true]);
});

test('a 5 whose belly curls up on the left is still a 5', () => {
  const body = [[82, 40], [78, 75], [74, 95], [112, 92], [150, 86], [186, 95], [207, 117], [224, 150], [226, 182], [210, 212], [179, 239], [152, 252], [123, 258], [102, 254], [85, 234], [76, 207], [72, 188], [73, 157]];
  assert.equal(recognize([body, [[83, 41], [190, 40]]], 5).digit, 5);
  // almost closed, but with bar and corner
  assert.equal(recognize([[...body, [73, 118]], [[83, 41], [190, 40]]], 5).digit, 5);
  // a letter F has a bar and no belly
  assert.notEqual(recognize([[[80, 40], [80, 230]], [[80, 40], [180, 38]], [[80, 125], [160, 124]]], 5).digit, 5);
});

test('a slanted 3 with a round belly is not a 5', () => {
  const three = [[57, 64], [75, 36], [108, 29], [139, 43], [147, 76], [124, 100], [93, 105], [128, 108], [157, 125], [172, 155], [163, 188], [136, 210], [102, 217], [68, 209]];
  assert.notEqual(recognize([three], 5).digit, 5);
});

test('a mirrored 6 is called mirrored, also when it leans', () => {
  for (const slant of [-.25, 0, .25]) {
    const six = toPad(taught(6)).map(s => s.map(([x, y]) => [360 - x + slant * y, y]));
    assert.equal(recognize(six, 6).kind, 'mirror', `slant ${slant}`);
  }
});

test('a 6 left open is unclear, not another number', () => {
  assert.equal(recognize(OPEN_SIX, 6).kind, 'unclear');
  assert.equal(recognize([[...OPEN_SIX[0], [172, 160]]], 6).kind, 'unclear');
});

test('a 2 is not a mirrored 5', () => {
  const two = [[[28, 68], [45, 42], [72, 47], [74, 77], [58, 105], [39, 130], [40, 145], [72, 145], [75, 145]]];
  assert.notEqual(recognize(two, 5).kind, 'mirror');
});

test('two digits side by side are not one', () => {
  const pair = (a, b, gap) => [...toPad(taught(a), { x: 20, h: 150 }), ...toPad(taught(b), { x: 20 + gap * 150, h: 150 })];
  for (const [a, b, expected] of [[6, 5, 6], [6, 6, 6], [5, 5, 5]]) {
    for (const gap of [.8, .95]) assert.notEqual(recognize(pair(a, b, gap), expected).kind, 'digit', `${a}${b}`);
  }
});

test('an open 4 is neither a 5 nor a 6, wherever its upright stands', () => {
  for (const left of [20, 45]) for (const right of [70, 95]) for (const top of [0, 30, 55]) {
    const four = [[[left + 15, 0], [left + 5, 60], [left - 15, 105], [120, 105]], [[right + 10, top], [right - 15, 200]]];
    for (const digit of [5, 6]) {
      const r = recognize(four.map(s => s.map(([x, y]) => [x + 90, y + 20])), digit);
      assert.ok(!(r.kind === 'digit' && r.digit === digit), `left ${left}, right ${right}, top ${top} passed as ${digit}`);
    }
  }
});
