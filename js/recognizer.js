// Handwriting engine: normalized arc-length samples, symmetric shape distance,
// ordered stroke comparison.
//
// Pure module without DOM access, so it runs in the browser and under Node (tests).
// A point is [x, y]; a stroke is a list of points; a drawing is a list of strokes.
// y grows downwards, as on a canvas.
import { DIGIT_VARIANTS } from './templates.js';

/** Thresholds of the recognizer. Tune here; tests/recognizer.test.js guards the behaviour. */
export const LIMITS = {
  minStrokeLength: 9,       // px; shorter strokes are ignored as accidental taps
  minHeight: 35,            // px
  maxAspect: 1.8,           // width / height; flatter is not a digit
  thinAspect: .3,           // narrower drawings (a "1") keep their proportions
  maxShapeError: .1,        // worse than this is "unclear"
  expectedMargin: .02,      // the digit that is asked for wins against others that fit about as well
  minMirrorMargin: .012,    // a mirrored match must beat the normal one by this much
  maxOrderedError: .27,     // stroke vs. template stroke, point by point
  maxStartError: .32,       // where a stroke begins ...
  maxEndError: .38,         // ... and ends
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
  return a.reduce((sum, p) => sum + Math.min(...b.map(q => dist(p, q))), 0) / a.length;
}

const cloudDistance = (x, y) => (nearest(x, y) + nearest(y, x)) / 2;

/** Symmetric shape distance, independent of stroke order and direction. */
export function shape(a, b) {
  return cloudDistance(cloud(a), cloud(b));
}

/** Point-by-point distance of two strokes; sensitive to writing direction. */
export function ordered(a, b) {
  const x = resample(a, 32);
  const y = resample(b, 32);
  return x.reduce((sum, p, i) => sum + dist(p, y[i]), 0) / 32;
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
      templates.push({ digit: Number(key), mirror, taught: variant.taught !== false, variant, s, cloud: cloud(s) });
    }
  }
}

/** Was the drawing written with the stroke order and direction of this template? */
function followsTemplate(s, template) {
  const L = LIMITS;
  return s.length === template.length && s.every((stroke, i) =>
    ordered(stroke, template[i]) < L.maxOrderedError
    && dist(stroke[0], template[i][0]) < L.maxStartError
    && dist(stroke.at(-1), template[i].at(-1)) < L.maxEndError);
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

/**
 * Stroke order rules for the digits the game teaches. They describe what matters
 * (where to start, which stroke comes first, which way it runs) instead of comparing
 * with one exact shape, so that every handwriting can pass.
 * `s` is the drawing with y scaled so that 0 is its top and 1 its bottom.
 */
const WRITING_RULES = {
  // 1: down and around the belly. 2: the bar on top, left to right.
  5(s) {
    if (s.length !== 2) return false;
    const [main, bar] = s;
    const b = box(bar);
    return main[0][1] < .3                                // starts at the top
      && main.at(-1)[1] > .6                              // ends at the bottom
      && b.bottom < .35                                   // the bar sits on top ...
      && b.right - b.left > 2 * (b.bottom - b.top)        // ... is flat ...
      && bar.at(-1)[0] > bar[0][0];                       // ... and runs to the right
  },
  // one stroke from the top, down the left side, closing the belly to the right
  6(s) {
    if (s.length !== 1) return false;
    const [stroke] = s;
    return stroke[0][1] < .3                              // starts at the top
      && stroke.at(-1)[1] > .35                           // ends in the belly
      && turning(stroke) < 0;                             // swings to the left first
  },
};

function isProper(digit, s) {
  if (WRITING_RULES[digit]) {
    const b = box(s.flat());
    const height = b.bottom - b.top || 1;
    return WRITING_RULES[digit](s.map(stroke => stroke.map(p => [p[0], (p[1] - b.top) / height])));
  }
  return templates.some(t => t.digit === digit && !t.mirror && t.taught && followsTemplate(s, t.s));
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
    });
  }
  return found;
}

const PEN = .05;        // pen width for looking at the drawing as it is
const MIN_LOOP = .03;   // smaller loops are slips of the pen

/**
 * What a digit must look like, whatever the handwriting: a 6 has one closed loop at
 * the bottom and none on top (a 4 has no loop, an 8 has two); a 5 has no loop.
 * This is checked in addition to the comparison with the templates.
 */
const STRUCTURE = {
  5: strokes => !loops(strokes, PEN).some(l => l.area >= MIN_LOOP),
  6(strokes) {
    if (loops(strokes, PEN).some(l => l.area >= MIN_LOOP && l.y <= .45)) return false;
    // a thicker pen forgives a belly that is not quite closed
    return [PEN, .12, .2].some(pen => loops(strokes, pen).some(l => l.area >= .01 && l.y > .45 && l.top > .2));
  },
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
  const clean = strokes.filter(s => s.length > 1 && strokeLength(s) > L.minStrokeLength);
  if (!clean.length) return { kind: 'small' };

  const { s, w, h } = normalize(clean);
  if (h < L.minHeight || w / h > L.maxAspect) return { kind: 'small' };

  const ink = cloud(s);
  const ranked = list
    .map(t => ({ digit: t.digit, mirror: t.mirror, error: cloudDistance(ink, t.cloud) }))
    .sort((a, b) => a.error - b.error);
  const none = { error: Infinity };
  const digit = (r, proper = isProper(r.digit, s)) => ({ kind: 'digit', digit: r.digit, proper, error: r.error });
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
  const isMirrored = flipped.error < wanted.error - L.minMirrorMargin;
  const bestWanted = isMirrored ? flipped : wanted;

  const plausible = STRUCTURE[expected]?.(clean) ?? true;

  if (plausible && bestWanted.error <= L.maxShapeError && bestWanted.error <= other.error + L.expectedMargin) {
    return isMirrored ? mirrored(flipped) : digit(wanted);
  }
  if (!other.mirror && other.error <= L.maxShapeError) return digit(other);
  return { kind: 'unclear' };
}
