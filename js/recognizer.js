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
  thinAspect: .45,          // narrower drawings (a "1") keep their proportions
  maxShapeError: .105,      // worse than this is "unclear"
  minMirrorMargin: .018,    // a mirrored match must beat the normal one by this much
  expectedMargin: .006,     // benefit of the doubt for the digit that is asked for
  minLengthRatio: .65,      // ink length relative to the template
  maxLengthRatio: 1.55,
  maxOrderedError: .27,     // stroke vs. template stroke, point by point
  maxStartError: .32,       // where a stroke begins ...
  maxEndError: .38,         // ... and ends
};

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Length of a single stroke. */
export function strokeLength(stroke) {
  return stroke.slice(1).reduce((sum, p, i) => sum + dist(p, stroke[i]), 0);
}

const inkLength = drawing => drawing.reduce((sum, stroke) => sum + strokeLength(stroke), 0);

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

/**
 * Stretch the drawing's bounding box to the unit box; also returns the original size.
 * Very thin drawings are centred instead of stretched, so a "1" stays a line.
 */
export function normalize(strokes) {
  const pts = strokes.flat();
  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  const sx = Math.max(w, LIMITS.thinAspect * h) || 1;
  const pad = (sx - w) / 2;
  return {
    s: strokes.map(s => s.map(p => [(p[0] - x0 + pad) / sx, (p[1] - y0) / (h || 1)])),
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
      templates.push({ digit: Number(key), mirror, taught: variant.taught !== false, s, cloud: cloud(s), length: inkLength(s) });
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

/**
 * Classify a drawing given in pixel coordinates.
 *
 * `expected` is the digit the game asks for. It gets the benefit of the doubt when
 * it fits almost as well as the best match.
 *
 * Returns one of
 *   { kind: 'small' }    nothing usable drawn (too small or too flat)
 *   { kind: 'unclear' }  no template matches well enough
 *   { kind: 'mirror', digit, proper: false, error }  mirror-inverted digit
 *   { kind: 'digit',  digit, proper, error }         proper: taught stroke order was used
 */
export function recognize(strokes, expected) {
  const L = LIMITS;
  const clean = strokes.filter(s => s.length > 1 && strokeLength(s) > L.minStrokeLength);
  if (!clean.length) return { kind: 'small' };

  const { s, w, h } = normalize(clean);
  if (h < L.minHeight || w / h > L.maxAspect) return { kind: 'small' };

  const ink = cloud(s);
  const length = inkLength(s);
  const fitsLength = t => length / t.length >= L.minLengthRatio && length / t.length <= L.maxLengthRatio;
  const ranked = templates
    .map(t => ({ t, error: cloudDistance(ink, t.cloud) }))
    .sort((a, b) => a.error - b.error);

  let best = ranked[0];
  // (a mirrored digit stays mirrored: that is exactly what we want to catch)
  if (expected !== undefined && best.t.digit !== expected) {
    const wanted = ranked.find(r => r.t.digit === expected && !r.t.mirror && fitsLength(r.t));
    if (wanted && wanted.error <= L.maxShapeError && wanted.error - best.error < L.expectedMargin) best = wanted;
  }
  if (best.error > L.maxShapeError) return { kind: 'unclear' };
  if (!fitsLength(best.t)) return { kind: 'unclear' };

  const digit = best.t.digit;
  if (best.t.mirror) {
    const normal = ranked.find(r => r.t.digit === digit && !r.t.mirror);
    if (normal.error - best.error < L.minMirrorMargin) return { kind: 'unclear' };
    return { kind: 'mirror', digit, proper: false, error: best.error };
  }

  const proper = templates.some(t => t.digit === digit && !t.mirror && t.taught && followsTemplate(s, t.s));
  return { kind: 'digit', digit, proper, error: best.error };
}
