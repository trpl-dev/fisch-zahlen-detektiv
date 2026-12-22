// Handwriting engine: ink normalized by its centre and spread, symmetric shape
// distance to templates, closed loops as structure, rules for the stroke order.
//
// Pure module without DOM access, so it runs in the browser and under Node (tests).
// A point is [x, y]; a stroke is a list of points; a drawing is a list of strokes.
// y grows downwards, as on a canvas.
import { DIGIT_VARIANTS, taughtVariant } from './templates.js';

/** Thresholds of the recognizer. Tune here; tests/recognizer.test.js guards the behaviour. */
export const LIMITS = {
  minStrokeLength: 9,       // px; shorter strokes are ignored as accidental taps
  minStrokeShare: .05,      // so are strokes shorter than this share of the longest one (smears)
  minHeight: 35,            // px
  maxAspect: 1.8,           // width / height; flatter is not a digit
  thinAspect: .3,           // narrower drawings (a "1") keep their proportions
  maxShapeError: .1,        // worse than this is "unclear"
  expectedMargin: .02,      // the digit that is asked for wins against others that fit about as well
  minMirrorMargin: .012,    // a mirrored match must beat the normal one by this much
};

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Length of a single stroke. */
export function strokeLength(stroke) {
  return stroke.slice(1).reduce((sum, p, i) => sum + dist(p, stroke[i]), 0);
}

/** n points evenly spaced along the stroke. */
export function resample(stroke, n) {
  if (!stroke.length) return [];
  const len = [0];
  for (let i = 1; i < stroke.length; i++) len.push(len[i - 1] + dist(stroke[i], stroke[i - 1]));
  const total = len.at(-1);
  if (total < 1e-8) return Array.from({ length: n }, () => stroke[0]);
  const out = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const t = total * i / (n - 1);
    while (j < len.length - 1 && len[j] < t) j++;
    const f = (t - len[j - 1]) / (len[j] - len[j - 1] || 1);
    out.push([
      stroke[j - 1][0] + f * (stroke[j][0] - stroke[j - 1][0]),
      stroke[j - 1][1] + f * (stroke[j][1] - stroke[j - 1][1]),
    ]);
  }
  return out;
}

/** How many standard deviations of ink fill the unit box. */
const SPREAD = 3.4;

/**
 * Bring a drawing into a common frame: its centre of ink goes to (.5, .5) and the
 * spread of the ink (standard deviation per axis) is made equal for every drawing.
 * Unlike the bounding box, this barely changes when a single stroke is a little
 * longer or shorter, e.g. the bar of a 5. Thin drawings stay thin.
 * Also returns the size of the bounding box in input units.
 */
export function normalize(strokes) {
  const all = strokes.flat();
  const xs = all.map(p => p[0]);
  const ys = all.map(p => p[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);

  // evenly spaced ink, so that slowly drawn parts do not weigh more
  const total = strokes.reduce((sum, s) => sum + strokeLength(s), 0);
  const ink = total > 0
    ? strokes.flatMap(s => resample(s, Math.max(2, Math.round(strokeLength(s) / total * 96))))
    : all;
  const mean = k => ink.reduce((sum, p) => sum + p[k], 0) / ink.length;
  const mx = mean(0);
  const my = mean(1);
  const deviation = (k, m) => Math.sqrt(ink.reduce((sum, p) => sum + (p[k] - m) ** 2, 0) / ink.length);
  const sy = deviation(1, my) || 1;
  const sx = Math.max(deviation(0, mx), LIMITS.thinAspect * sy);
  return {
    s: strokes.map(s => s.map(p => [(p[0] - mx) / (SPREAD * sx) + .5, (p[1] - my) / (SPREAD * sy) + .5])),
    w,
    h,
  };
}

/** Unordered point cloud of a normalized drawing, density proportional to stroke length. */
function cloud(strokes) {
  return strokes.flatMap(t => resample(t, Math.max(8, Math.min(70, Math.round(strokeLength(t) * 30)))));
}

/** Mean distance from each point of a to its nearest point in b. */
function nearest(a, b) {
  // plain loops: this runs for every template and has to be fast
  let sum = 0;
  for (const p of a) {
    let min = Infinity;
    for (const q of b) {
      const dx = p[0] - q[0];
      const dy = p[1] - q[1];
      const d = dx * dx + dy * dy;
      if (d < min) min = d;
    }
    sum += Math.sqrt(min);
  }
  return sum / a.length;
}

const cloudDistance = (x, y) => (nearest(x, y) + nearest(y, x)) / 2;

/** Symmetric shape distance, independent of stroke order and direction. */
export function shape(a, b) {
  return cloudDistance(cloud(a), cloud(b));
}

/** Template strokes in real proportions (unit height, width = aspect). */
export function realStrokes(variant) {
  const aspect = variant.aspect ?? .62;
  return variant.strokes.map(s => s.map(p => [p[0] * aspect, p[1]]));
}

/** Every variant of every digit, as a normal and (where it differs) a mirrored template. */
export const templates = [];
for (const [key, variants] of Object.entries(DIGIT_VARIANTS)) {
  for (const variant of variants) {
    const base = normalize(realStrokes(variant)).s;
    for (const mirror of variant.mirror === false ? [false] : [false, true]) {
      const s = base.map(t => t.map(p => [mirror ? 1 - p[0] : p[0], p[1]]));
      templates.push({ digit: Number(key), mirror, variant, s, cloud: cloud(s) });
    }
  }
}

const box = stroke => {
  const xs = stroke.map(p => p[0]);
  const ys = stroke.map(p => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

/** Twice the signed area enclosed by a stroke; positive when drawn clockwise on screen. */
const turning = stroke => stroke.reduce((sum, p, i) => {
  const q = stroke[(i + 1) % stroke.length];
  return sum + p[0] * q[1] - q[0] * p[1];
}, 0);

const isFlat = stroke => { const b = box(stroke); return b.right - b.left > 2 * (b.bottom - b.top); };
const isUpright = stroke => { const b = box(stroke); return b.bottom - b.top > 2 * (b.right - b.left); };
/** Does the stroke set off to the left? */
const startsLeftwards = stroke => resample(stroke, 25)[3][0] < stroke[0][0];

/**
 * Stroke order rules. They describe what matters (where to start, which stroke comes
 * first, which way it runs) instead of comparing with one exact shape, so that every
 * handwriting can pass. `s` is the drawing scaled to its bounding box: x and y run
 * from 0 (left, top) to 1 (right, bottom). Points are [x, y].
 */
const WRITING_RULES = {
  // from the top, round to the left, closed
  0: s => s.length === 1
    && s[0][0][1] < .35
    && dist(s[0][0], s[0].at(-1)) < .45
    && turning(s[0]) < 0,
  // (up to the top and) straight down
  1: s => s.length === 1
    && s[0][0][1] < .7
    && s[0].at(-1)[1] > .8,
  // over the top, down to the left, along the bottom to the right
  2: s => s.length === 1
    && s[0][0][1] < .45 && s[0][0][0] < .6
    && s[0].at(-1)[1] > .75 && s[0].at(-1)[0] > .6,
  // from top left, two bumps, ending bottom left
  3: s => s.length === 1
    && s[0][0][1] < .35 && s[0][0][0] < .6
    && s[0].at(-1)[1] > .65 && s[0].at(-1)[0] < .6,
  // 1: down to the left and across. 2: the upright stroke, downwards
  4: s => s.length === 2
    && s[0][0][1] < .3 && s[0].at(-1)[0] > .6
    && isUpright(s[1]) && s[1].at(-1)[1] > s[1][0][1] && s[1].at(-1)[1] > .8,
  // 1: down and around the belly. 2: the bar on top, left to right
  5: s => s.length === 2
    && s[0][0][1] < .3 && s[0].at(-1)[1] > .6
    && box(s[1]).bottom < .35 && isFlat(s[1]) && s[1].at(-1)[0] > s[1][0][0],
  // one stroke from the top, down the left side, closing the belly to the right
  6: s => s.length === 1
    && s[0][0][1] < .3
    && s[0].at(-1)[1] > .35
    && turning(s[0]) < 0,
  // bar to the right, then down; a cross bar may follow
  7: s => (s.length === 1 || s.length === 2)
    && s[0][0][1] < .25 && s[0][0][0] < .45 && s[0].at(-1)[1] > .8
    && (s.length === 1 || isFlat(s[1])),
  // from the top to the left, like an S, and back up
  8: s => s.length === 1
    && s[0][0][1] < .3 && s[0].at(-1)[1] < .45
    && startsLeftwards(s[0]),
  // circle to the left from the top right, then down
  9: s => s.length === 1
    && s[0][0][1] < .45 && s[0][0][0] > .5
    && s[0].at(-1)[1] > .7
    && startsLeftwards(s[0]),
};

/**
 * The strokes as they were meant: a stroke that goes on where the last one ended is the same
 * one (the pen was only lifted for a moment). After the taught strokes, dots and strokes along
 * ink that is already there only touch up the digit; a new part of it, however short, counts.
 */
function meantStrokes(digit, strokes, height) {
  const joined = [];
  for (const stroke of strokes) {
    const last = joined.at(-1);
    if (last && dist(last.at(-1), stroke[0]) <= .12 * height) joined[joined.length - 1] = [...last, ...stroke];
    else joined.push(stroke);
  }
  const longest = Math.max(...joined.map(strokeLength));
  const isTouchUp = (stroke, i) => {
    if (i < taughtVariant(digit).strokes.length) return false;
    if (strokeLength(stroke) < .1 * longest) return true;
    const ink = joined.slice(0, i).flatMap(s => resample(s, 80));
    return strokeLength(stroke) < .35 * longest
      && resample(stroke, 12).every(p => ink.some(q => dist(p, q) < .1 * height));
  };
  return joined.filter((s, i) => !isTouchUp(s, i));
}

function isProper(digit, s) {
  const b = box(s.flat());
  const width = b.right - b.left || 1;
  const height = b.bottom - b.top || 1;
  return WRITING_RULES[digit](s.map(stroke => stroke.map(p => [(p[0] - b.left) / width, (p[1] - b.top) / height])));
}

/**
 * Closed loops in a drawing, found by flood filling a small raster picture of it.
 * `thickness` is the pen width as a fraction of the drawing's height; a thicker pen
 * closes small gaps. Returns [{ area, y, top }]: area as a fraction of the bounding
 * box, y and top (centre and upper edge of the loop) from 0 = top to 1 = bottom.
 */
export function loops(strokes, thickness) {
  const SIZE = 72;
  const MARGIN = 10;   // wider than any pen, so the outside stays one connected area
  const b = box(strokes.flat());
  const w = b.right - b.left;
  const h = b.bottom - b.top || 1;
  const scale = (SIZE - 2 * MARGIN - 1) / Math.max(w, h);
  const radius = Math.min(MARGIN - 2, Math.max(.6, thickness * h * scale / 2));
  const INK = 1;
  const OUTSIDE = 2;
  const grid = new Uint8Array(SIZE * SIZE);

  for (const stroke of strokes) {
    for (const p of resample(stroke, Math.max(2, Math.ceil(strokeLength(stroke) * scale * 2)))) {
      const cx = MARGIN + (p[0] - b.left) * scale;
      const cy = MARGIN + (p[1] - b.top) * scale;
      for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(SIZE - 1, Math.ceil(cy + radius)); y++) {
        for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(SIZE - 1, Math.ceil(cx + radius)); x++) {
          if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) grid[y * SIZE + x] = INK;
        }
      }
    }
  }

  /** Fill the empty area connected to `start` with `mark`; returns its cells. */
  const fill = (start, mark) => {
    const cells = [];
    const stack = [start];
    grid[start] = mark;
    while (stack.length) {
      const cell = stack.pop();
      cells.push(cell);
      const x = cell % SIZE;
      for (const next of [cell - SIZE, cell + SIZE, x > 0 ? cell - 1 : -1, x < SIZE - 1 ? cell + 1 : -1]) {
        if (next >= 0 && next < grid.length && grid[next] === 0) {
          grid[next] = mark;
          stack.push(next);
        }
      }
    }
    return cells;
  };

  fill(0, OUTSIDE);  // the margin keeps the corner free of ink
  const found = [];
  for (let cell = 0; cell < grid.length; cell++) {
    if (grid[cell] !== 0) continue;
    const ys = fill(cell, OUTSIDE + 1).map(c => (Math.floor(c / SIZE) - MARGIN) / (h * scale));
    found.push({
      area: ys.length / ((w * scale + 1) * (h * scale + 1)),
      y: ys.reduce((sum, y) => sum + y, 0) / ys.length,
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    });
  }
  return found;
}

const PEN = .05;        // pen width for looking at the drawing as it is
const MIN_LOOP = .03;   // smaller loops are slips of the pen
const THICKER = [PEN, .12, .2];   // a thicker pen forgives a loop that is not quite closed

const hasLoop = (strokes, pens, test) => pens.some(pen => loops(strokes, pen).some(l => l.area >= .01 && test(l)));
const noLoop = (strokes, test, min = MIN_LOOP, pen = PEN) => !loops(strokes, pen).some(l => l.area >= min && test(l));

/**
 * Just below the bar, a 5 has its stem on the left; a 3 with a flat top has its ink
 * further right. True when there is no ink to judge by.
 */
function stemOnLeft(strokes) {
  const b = box(strokes.flat());
  const width = b.right - b.left || 1;
  const height = b.bottom - b.top || 1;
  const ink = strokes.flatMap(s => resample(s, 60)).map(p => [(p[0] - b.left) / width, (p[1] - b.top) / height]);
  const top = ink.filter(p => p[1] <= .2).map(p => p[0]);
  const below = ink.filter(p => p[1] >= .12 && p[1] <= .25).map(p => p[0]);
  if (!below.length) return true;
  const middle = (Math.min(...top) + Math.max(...top)) / 2;
  return Math.min(...below) < Math.max(middle - .05, .45);
}

/** Is this stroke the bar of a 5, all in the upper part? */
function isBar(stroke, strokes) {
  const b = box(strokes.flat());
  return box(stroke).bottom < b.top + .4 * (b.bottom - b.top);
}

/**
 * Is the drawing open at the top like a cup? A 4 that is not closed is; a 5 or a 6 is not.
 * Measured as the water it would hold in the rain, as a share of its bounding box.
 */
function isCup(strokes) {
  const COLUMNS = 24;
  const MOST = .08;   // small dents, e.g. between the stem and a detached bar, are fine
  const b = box(strokes.flat());
  const width = b.right - b.left || 1;
  const height = b.bottom - b.top || 1;
  const surface = Array(COLUMNS).fill(1);   // uppermost ink per column, 0 = top, 1 = bottom
  for (const [x, y] of strokes.flatMap(s => resample(s, 120))) {
    const column = Math.min(COLUMNS - 1, Math.floor((x - b.left) / width * COLUMNS));
    surface[column] = Math.min(surface[column], (y - b.top) / height);
  }
  const water = surface.reduce((sum, bottom, i) => {
    const level = Math.max(Math.min(...surface.slice(0, i + 1)), Math.min(...surface.slice(i)));
    return sum + bottom - level;
  }, 0);
  return water / COLUMNS > MOST;
}

/**
 * What a drawing looks like from one side, row by row: how far the ink is from that
 * side, and the bays, i.e. how much deeper the ink lies than both above and below.
 */
function sideView(strokes, side) {
  const ROWS = 24;
  const b = box(strokes.flat());
  const width = b.right - b.left || 1;
  const height = b.bottom - b.top || 1;
  const edge = Array(ROWS).fill(1);
  for (const [x, y] of strokes.flatMap(s => resample(s, 120))) {
    const row = Math.min(ROWS - 1, Math.floor((y - b.top) / height * ROWS));
    edge[row] = Math.min(edge[row], (side === 'left' ? x - b.left : b.right - x) / width);
  }
  /** Mean depth of the bays in these rows; the ink has to come back before row `until`. */
  const bay = (from, to, until = ROWS) => edge.slice(from, to).reduce((sum, d, i) => sum
    + d - Math.max(Math.min(...edge.slice(0, from + i + 1)), Math.min(...edge.slice(from + i, until))), 0) / ROWS;
  return { edge, bay };
}

/**
 * A 5 is open like an S: below to the left (a 0, 8 or C is not), above to the right
 * (a 9 is not) and not above to the left (a 3 is).
 */
function opensLikeFive(strokes) {
  const left = sideView(strokes, 'left');
  const right = sideView(strokes, 'right');
  const neck = Math.max(...right.edge.slice(3, 8)) - Math.min(...right.edge.slice(12, 21));
  const above = right.bay(0, 14);
  const hasBar = strokes.some(s => isBar(s, strokes));
  // the belly may curl up almost to the stem when there is a bar and a belly low on the right
  const curled = hasBar && Math.max(...right.edge.slice(3, 8)) - Math.min(...right.edge.slice(16, 21)) > .33;
  if (left.bay(7, 24) < .04 && !curled) return false;
  if (neck < .06 || (neck < .33 && left.bay(0, 9, 13) > .01)) return false;
  // several strokes, but no bar: two long strokes that cross are a 4
  return strokes.length === 1 || above >= .1 || hasBar;
}

/** Are there two tall parts side by side, like a "65"? */
function isSeveralDigits(strokes) {
  const all = box(strokes.flat());
  const height = all.bottom - all.top;
  const parts = [];
  for (const b of strokes.map(box).sort((x, y) => x.left - y.left)) {
    const last = parts.at(-1);
    if (last && b.left <= last.right + .05 * height) {
      last.right = Math.max(last.right, b.right);
      last.top = Math.min(last.top, b.top);
      last.bottom = Math.max(last.bottom, b.bottom);
    } else {
      parts.push(b);
    }
  }
  return parts.filter(p => p.bottom - p.top > .6 * height).length > 1;
}

const flip = strokes => strokes.map(s => s.map(p => [-p[0], p[1]]));

/**
 * What a digit must look like, whatever the handwriting: a 6 has one closed loop at
 * the bottom and none on top (a 4 has no loop, an 8 has two); a 5 has no loop and its
 * stem on the left; neither is open at the top like a 4, and a 5
 * does not stand on a single line.
 * This is checked in addition to the comparison with the templates.
 */
const STRUCTURE = {
  0: s => hasLoop(s, [PEN, .12], l => l.area >= .15),
  1: s => noLoop(s, () => true, .06),
  2: s => noLoop(s, () => true, .06),
  3: s => noLoop(s, () => true, .06),
  4: s => noLoop(s, l => l.y > .6),
  5: s => {
    // without the bar: it may hang a little apart from the stem or close to the belly
    const body = s.filter(t => !isBar(t, s));
    return noLoop(s, () => true) && noLoop(body, l => l.y < .45, MIN_LOOP, .12)
      && stemOnLeft(s) && !(isCup(s) && isCup(body)) && opensLikeFive(s);
  },
  6: s => !isCup(s) && noLoop(s, l => l.y <= .45) && noLoop(s, l => l.y <= .45, MIN_LOOP, .2)
    && sideView(s, 'left').bay(0, 24) <= .03 && hasLoop(s, THICKER, l => l.y > .45 && l.top > .2 && l.bottom > .8),
  7: s => noLoop(s, () => true, .06),
  8: s => hasLoop(s, [PEN, .12], l => l.y < .5) && hasLoop(s, [PEN, .12], l => l.y > .5),
  9: s => noLoop(s, l => l.y > .6) && hasLoop(s, THICKER, l => l.y < .5),
};

/**
 * Classify a drawing given in pixel coordinates.
 *
 * `expected` is the digit the game asks for. Handwriting varies a lot, so the game
 * decides in favour of the child: the expected digit wins unless another digit or
 * its mirror image fits clearly better.
 *
 * Returns one of
 *   { kind: 'small' }    nothing usable drawn (too small or too flat)
 *   { kind: 'unclear' }  no template matches well enough
 *   { kind: 'mirror', digit, proper: false, error }  mirror-inverted digit
 *   { kind: 'digit',  digit, proper, error }         proper: taught stroke order was used
 */
export function recognize(strokes, expected, list = templates) {
  const L = LIMITS;
  const longest = Math.max(0, ...strokes.map(strokeLength));
  const clean = strokes.filter(s => strokeLength(s) > Math.max(L.minStrokeLength, L.minStrokeShare * longest));
  if (!clean.length) return { kind: 'small' };

  const { s, w, h } = normalize(clean);
  if (h < L.minHeight || w / h > L.maxAspect) return { kind: 'small' };
  if (isSeveralDigits(clean)) return { kind: 'unclear' };

  const ink = cloud(s);
  const ranked = list
    .map(t => ({ digit: t.digit, mirror: t.mirror, error: cloudDistance(ink, t.cloud) }))
    .sort((a, b) => a.error - b.error);
  const none = { error: Infinity };
  const inOrder = d => isProper(d, clean) || isProper(d, meantStrokes(d, clean, h));
  const digit = (r, proper = inOrder(r.digit)) => ({ kind: 'digit', digit: r.digit, proper, error: r.error });
  const mirrored = r => ({ kind: 'mirror', digit: r.digit, proper: false, error: r.error });

  if (expected === undefined) {
    const best = ranked[0];
    if (best.error > L.maxShapeError) return { kind: 'unclear' };
    if (!best.mirror) return digit(best);
    const normal = ranked.find(r => r.digit === best.digit && !r.mirror);
    return normal.error - best.error < L.minMirrorMargin ? { kind: 'unclear' } : mirrored(best);
  }

  const wanted = ranked.find(r => r.digit === expected && !r.mirror) ?? none;
  const flipped = ranked.find(r => r.digit === expected && r.mirror) ?? none;
  const other = ranked.find(r => r.digit !== expected) ?? none;
  const fits = drawing => STRUCTURE[expected]?.(drawing) ?? true;
  const isMirrored = flipped.error < wanted.error - L.minMirrorMargin
    || (flipped.error < wanted.error && !fits(clean) && fits(flip(clean)));
  const bestWanted = isMirrored ? flipped : wanted;

  const plausible = fits(isMirrored ? flip(clean) : clean);
  // no leniency for "mirrored" when a normal digit fits better: a 2 is not a mirrored 5
  const margin = isMirrored && !other.mirror ? 0 : L.expectedMargin;

  if (plausible && bestWanted.error <= L.maxShapeError && bestWanted.error <= other.error + margin) {
    return isMirrored ? mirrored(flipped) : digit(wanted);
  }
  // Another digit only counts when it fits better. Otherwise it is the expected one with a
  // flaw (e.g. a 6 left open), and "count again" would be the wrong hint.
  // Nor does it count when the drawing is built like the expected one but not like the other.
  if (!other.mirror && other.error <= L.maxShapeError && other.error < bestWanted.error
    && (STRUCTURE[other.digit](clean) || !fits(clean))) return digit(other);
  return { kind: 'unclear' };
}
