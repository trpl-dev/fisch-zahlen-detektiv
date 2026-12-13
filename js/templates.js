// How each digit is written. Pure data, no DOM.
//
// Coordinates are a unit box, x to the right, y downwards. Each digit has one or
// more variants; the first variant is the one taught in the writing guide.
//   strokes  in the order and direction they should be written
//   taught   false: the shape counts as the digit, but never as "proper" writing
//            (only for digits without a rule in WRITING_RULES, see recognizer.js)
//   aspect   real width / height, used to draw the guide and to keep thin digits thin
//   mirror   false for shapes that look the same mirrored

const rad = deg => deg * Math.PI / 180;

/** Points on an ellipse from angle a0 to a1 (degrees; 0 = right, 90 = down). */
function arc(cx, cy, rx, ry, a0, a1) {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 12));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = rad(a0 + (a1 - a0) * i / n);
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

/** Catmull-Rom smoothing of a hand-placed curve without corners. */
function smooth(pts, steps = 4) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t
        + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
        + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts.at(-1));
  return out;
}

/** Upright figure eight, starting at the top and swinging left first. */
function eight() {
  return Array.from({ length: 49 }, (_, i) => {
    const t = i / 48 * 2 * Math.PI;
    return [.5 - .5 * Math.sin(2 * t) * (t < Math.PI / 2 || t > 3 * Math.PI / 2 ? .86 : 1), .5 - .5 * Math.cos(t)];
  });
}

const five = [
  // 1: down, then the belly
  [[.12, 0], [.10, .40], ...arc(.45, .68, .44, .32, -128, 140)],
  // 2: top bar, left to right
  [[.12, 0], [.87, 0]],
];

const six = [
  // start top right, swing down left, close the belly to the right
  smooth([[.76, 0], [.52, .07], [.30, .23], [.15, .42], [.08, .61], [.11, .80], [.24, .94], [.45, 1], [.68, .96], [.85, .82], [.87, .65], [.77, .51], [.59, .43], [.37, .44], [.18, .55], [.09, .65]]),
];

const nineLoop = arc(.5, .3, .5, .3, -20, -380);

// The same digits as children really write them: angular, slanted, with a small
// or a wide belly. They only widen what is recognized; the guide shows the first
// variant of each digit.
const HANDWRITTEN = {
  5: [
    // angular belly
    { aspect: 0.53, strokes: [[[0.05, 0], [0.05, 0.45], [0.81, 0.45], [0.9, 0.55], [0.9, 0.9], [0.71, 1], [0, 1]], [[0.05, 0], [1, 0]]] },
    // boxy
    { aspect: 0.58, strokes: [[[0.09, 0], [0.05, 0.42], [0.82, 0.42], [0.82, 1], [0, 1]], [[0.09, 0], [1, 0.03]]] },
    // small belly
    { aspect: 0.4, strokes: [[[0.06, 0.02], [0, 0.6], [0.41, 0.55], [0.82, 0.64], [0.88, 0.83], [0.59, 1], [0, 0.98]], [[0.06, 0.02], [1, 0]]] },
    // slanted
    { aspect: 0.67, strokes: [[[0.38, 0.02], [0.21, 0.49], [0.48, 0.44], [0.72, 0.53], [0.76, 0.77], [0.55, 0.98], [0.1, 1], [0, 0.93]], [[0.38, 0.02], [1, 0]]] },
    // long bar
    { aspect: 0.75, strokes: [[[0.1, 0.05], [0.07, 0.45], [0.3, 0.38], [0.57, 0.42], [0.7, 0.63], [0.6, 0.88], [0.3, 1], [0, 0.93]], [[0.1, 0.05], [1, 0]]] },
    // wide belly
    { aspect: 0.88, strokes: [[[0.11, 0], [0.08, 0.34], [0.44, 0.27], [0.89, 0.39], [1, 0.68], [0.78, 0.95], [0.33, 1], [0, 0.88]], [[0.11, 0], [0.78, 0]]] },
    // little hook where the belly starts
    { aspect: 0.48, strokes: [[[0.05, 0.02], [0, 0.47], [0.11, 0.39], [0.63, 0.37], [1, 0.52], [1, 0.8], [0.63, 1], [0, 0.97]], [[0, 0], [0.95, 0]]] },
    // bar a little low
    { aspect: 0.53, strokes: [[[0.08, 0], [0.06, 0.44], [0.47, 0.37], [0.9, 0.49], [0.97, 0.77], [0.66, 1], [0.06, 0.96]], [[0, 0.04], [1, 0.06]]] },
    // tall and narrow
    { aspect: 0.3, strokes: [[[0.07, 0.01], [0.04, 0.53], [0.48, 0.47], [0.89, 0.53], [1, 0.78], [0.62, 1], [0, 0.96]], [[0.07, 0.01], [0.89, 0]]] },
  ],
  6: [
    // round
    { aspect: 0.49, strokes: [[[0.9, 0], [0.43, 0.14], [0.1, 0.42], [0, 0.7], [0.19, 0.93], [0.57, 1], [0.9, 0.91], [1, 0.72], [0.81, 0.58], [0.43, 0.56], [0.1, 0.7]]] },
    // straight stem
    { aspect: 0.4, strokes: [[[0.94, 0], [0.12, 0.56], [0, 0.79], [0.24, 0.98], [0.71, 1], [1, 0.86], [0.94, 0.67], [0.53, 0.6], [0.09, 0.72]]] },
    // small loop
    { aspect: 0.3, strokes: [[[0.92, 0], [0.31, 0.26], [0, 0.58], [0, 0.86], [0.31, 1], [0.77, 1], [1, 0.88], [0.85, 0.77], [0.46, 0.74], [0.08, 0.84]]] },
    // big loop
    { aspect: 0.6, strokes: [[[0.6, 0], [0.2, 0.24], [0, 0.57], [0.08, 0.86], [0.44, 1], [0.84, 0.93], [1, 0.71], [0.84, 0.5], [0.44, 0.45], [0.08, 0.6]]] },
    // upright
    { aspect: 0.35, strokes: [[[0.47, 0], [0.13, 0.28], [0, 0.6], [0.07, 0.88], [0.4, 1], [0.87, 0.95], [1, 0.79], [0.73, 0.65], [0.33, 0.65], [0.04, 0.77]]] },
    // curl at the top
    { aspect: 0.43, strokes: [[[0.95, 0.08], [0.73, 0], [0.35, 0.1], [0.08, 0.38], [0, 0.71], [0.18, 0.95], [0.62, 1], [0.96, 0.89], [1, 0.73], [0.73, 0.61], [0.35, 0.64], [0.04, 0.78]]] },
    // loop crossing the stem
    { aspect: 0.44, strokes: [[[0.89, 0], [0.32, 0.33], [0.11, 0.65], [0.21, 0.91], [0.58, 1], [0.95, 0.91], [1, 0.72], [0.68, 0.63], [0.26, 0.67], [0, 0.79]]] },
    // flat loop
    { aspect: 0.61, strokes: [[[0.72, 0], [0.32, 0.27], [0.04, 0.61], [0, 0.83], [0.24, 1], [0.72, 1], [1, 0.88], [0.92, 0.73], [0.56, 0.66], [0.16, 0.71]]] },
  ],
};

export const DIGIT_VARIANTS = {
  0: [
    // start at the top, go left (counter-clockwise)
    { strokes: [arc(.5, .5, .5, .5, -90, -450)], mirror: false },
    // starting a little to the right, like a "c" that closes, is just as good
    { strokes: [arc(.5, .5, .5, .5, -50, -410)], mirror: false },
  ],
  1: [
    // up to the top, then straight down
    { strokes: [[[0, .40], [1, 0], [1, 1]]], aspect: .38 },
    { strokes: [[[0, .28], [1, 0], [1, 1]]], aspect: .2 },
    { strokes: [[[.5, 0], [.5, 1]]], aspect: .02, mirror: false, taught: false },
  ],
  2: [
    // over the top, down to the left, bottom bar to the right
    { strokes: [[...arc(.5, .3, .46, .3, -165, 25), [.45, .68], [0, 1], [1, 1]]] },
  ],
  3: [
    // two bumps to the right, top to bottom
    { strokes: [[...arc(.42, .25, .5, .25, -150, 90), ...arc(.42, .75, .58, .25, -90, 150)]] },
  ],
  4: [
    // 1: down to the left, then to the right. 2: straight down
    { strokes: [[[.55, 0], [0, .66], [1, .66]], [[.72, .28], [.72, 1]]] },
    // closed top, as in print
    { strokes: [[[.72, 0], [0, .66], [1, .66]], [[.72, 0], [.72, 1]]], taught: false },
  ],
  5: [
    { strokes: five },
    ...HANDWRITTEN[5],
  ],
  6: [
    { strokes: six },
    ...HANDWRITTEN[6],
  ],
  7: [
    // bar to the right, then down to the left
    { strokes: [[[0, 0], [1, 0], [.35, 1]]] },
    // with the cross bar common in Germany
    { strokes: [[[0, 0], [1, 0], [.35, 1]], [[.3, .5], [.95, .5]]] },
  ],
  8: [
    // start at the top, swing left like an S, come back up
    { strokes: [eight()], mirror: false },
  ],
  9: [
    // circle to the left, then down with a hook
    { strokes: [[...nineLoop, [1, .32], ...smooth([[.99, .55], [.9, .82], [.68, .97], [.4, 1], [.15, .9]])]] },
    // straight tail
    { strokes: [[...nineLoop, [1, .32], [.95, .7], [.8, 1]]] },
  ],
};

export const DIGITS = Object.keys(DIGIT_VARIANTS).map(Number);

/** The variant shown in the writing guide. */
export const taughtVariant = digit => DIGIT_VARIANTS[digit][0];
