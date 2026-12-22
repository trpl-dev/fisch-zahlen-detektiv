// Where the fish sit in the pond. Pure functions, no DOM.
//
// Positions are fish centres as fractions of the pond's width and height. The pond
// is twice as wide as high (see .pond in css/style.css), a fish 1.9 times as wide as high.

const POND_ASPECT = 2;
const FISH_ASPECT = 155 / 82;

/** Fish height as a fraction of the pond height, for a width given as fraction of the pond width. */
export const fishHeight = width => width / FISH_ASPECT * POND_ASPECT;

const grid = (n, cols, width) => {
  const rows = Math.ceil(n / cols);
  return {
    width,
    positions: Array.from({ length: n }, (_, i) => ({
      x: (i % cols + .5) / cols,
      y: (Math.floor(i / cols) + .5) / rows,
    })),
  };
};

// Like the pips on a die
const DICE = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

function scatter(n, random) {
  const width = .21;
  const height = fishHeight(width);
  const positions = [];
  for (let tries = 0; positions.length < n && tries < 2000; tries++) {
    const p = {
      x: width / 2 + .02 + random() * (1 - width - .04),
      y: height / 2 + .03 + random() * (1 - height - .06),
    };
    const free = positions.every(q => Math.abs(p.x - q.x) > width * 1.04 || Math.abs(p.y - q.y) > height * 1.08);
    if (free) positions.push(p);
  }
  // from left to right, the order in which the fish are counted out
  positions.sort((a, b) => a.x - b.x);
  return positions.length === n ? { width, positions } : null;
}

export const LAYOUTS = {
  /** rows of three */
  rows: n => grid(n, 3, .26),
  /** rows of five, like a ten frame */
  fives: n => grid(n, 5, .17),
  /** dice pattern, up to six */
  dice: n => DICE[n] && { width: .24, positions: DICE[n].map(([c, r]) => ({ x: .18 + c * .32, y: .2 + r * .3 })) },
  /** anywhere, without overlap */
  scatter,
};

/**
 * Arrange n fish. `kind` picks a layout from LAYOUTS; without it one is chosen at random.
 * Returns { kind, width, positions: [{x, y}] }.
 */
export function arrange(n, random = Math.random, kind) {
  const kinds = kind ? [kind] : Object.keys(LAYOUTS).sort(() => random() - .5);
  for (const k of [...kinds, 'rows']) {
    const layout = LAYOUTS[k](n, random);
    if (layout) return { kind: k, ...layout };
  }
}
