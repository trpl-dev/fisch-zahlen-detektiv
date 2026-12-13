// Handwriting engine: normalized arc-length samples, symmetric shape distance,
// ordered stroke comparison.
//
// Pure module without DOM access, so it runs in the browser and under Node (tests).
// A point is [x, y]; a stroke is a list of points; a drawing is a list of strokes.
// y grows downwards, as on a canvas.

/**
 * Ideal way to write each digit, in a unit box (0..1). The stroke order and
 * direction given here is the one that counts as "proper".
 */
export const RAW_TEMPLATES = {
  5: [
    // 1: down, then the belly
    [[.12, 0], [.10, .15], [.08, .40], [.30, .36], [.57, .37], [.79, .49], [.89, .65], [.86, .81], [.71, .94], [.49, 1], [.24, .97], [.08, .88]],
    // 2: top bar, left to right
    [[.12, 0], [.40, 0], [.66, 0], [.87, 0]],
  ],
  6: [
    // one stroke: start top right, swing down left, close the belly to the right
    [[.76, 0], [.52, .07], [.30, .23], [.15, .42], [.08, .61], [.11, .80], [.24, .94], [.45, 1], [.68, .96], [.85, .82], [.87, .65], [.77, .51], [.59, .43], [.37, .44], [.18, .55], [.09, .65]],
  ],
};

/** Thresholds of the recognizer. Tune here; tests/recognizer.test.js guards the behaviour. */
export const LIMITS = {
  minStrokeLength: 9,       // px; shorter strokes are ignored as accidental taps
  minWidth: 18,             // px
  minHeight: 35,            // px
  minAspect: .17,           // width / height
  maxAspect: 1.8,
  maxShapeError: .105,      // worse than this is "unclear"
  minMirrorMargin: .018,    // a mirrored match must beat the normal one by this much
  minLengthRatio: .65,      // ink length relative to the template
  maxLengthRatio: 1.55,
  maxOrderedError: .27,     // main stroke vs. template, point by point
  maxOrderedErrorBar: .20,  // top bar of the 5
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

/** Stretch the drawing's bounding box to the unit box; also returns the original size. */
export function normalize(strokes) {
  const pts = strokes.flat();
  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  return {
    s: strokes.map(s => s.map(p => [(p[0] - x0) / (w || 1), (p[1] - y0) / (h || 1)])),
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

/** Symmetric shape distance, independent of stroke order and direction. */
export function shape(a, b) {
  const x = cloud(a);
  const y = cloud(b);
  return (nearest(x, y) + nearest(y, x)) / 2;
}

/** Point-by-point distance of two strokes; sensitive to writing direction. */
export function ordered(a, b) {
  const x = resample(a, 32);
  const y = resample(b, 32);
  return x.reduce((sum, p, i) => sum + dist(p, y[i]), 0) / 32;
}

/** Every digit as a normal and as a mirrored template. */
export const templates = [];
for (const digit of Object.keys(RAW_TEMPLATES).map(Number)) {
  const base = normalize(RAW_TEMPLATES[digit]).s;
  for (const mirror of [false, true]) {
    const s = base.map(t => t.map(p => [mirror ? 1 - p[0] : p[0], p[1]]));
    templates.push({ digit, mirror, s });
  }
}

/** Was the digit written with the taught stroke order and direction? s is normalized. */
function isProper(digit, s, template) {
  const L = LIMITS;
  if (digit === 5 && s.length === 2) {
    const [a, b] = s;
    const start = a[0];
    const end = b.at(-1);
    return ordered(a, template[0]) < L.maxOrderedError
      && ordered(b, template[1]) < L.maxOrderedErrorBar
      && start[1] < .28            // main stroke starts at the top
      && b[0][1] < .25             // bar sits at the top ...
      && end[1] < .25
      && end[0] - b[0][0] > .40;   // ... and runs left to right
  }
  if (digit === 6 && s.length === 1) {
    const a = s[0];
    return ordered(a, template[0]) < L.maxOrderedError
      && a[0][1] < .30             // starts at the top ...
      && a[0][0] > .40             // ... right
      && a.at(-1)[1] > .33;        // ends in the belly
  }
  return false;
}

/**
 * Classify a drawing given in pixel coordinates.
 *
 * Returns one of
 *   { kind: 'small' }    nothing usable drawn (too small or extreme aspect ratio)
 *   { kind: 'unclear' }  no template matches well enough
 *   { kind: 'mirror', digit, proper, error }  mirror-inverted digit
 *   { kind: 'digit',  digit, proper, error }  proper: taught stroke order was used
 */
export function recognize(strokes) {
  const L = LIMITS;
  const clean = strokes.filter(s => s.length > 1 && strokeLength(s) > L.minStrokeLength);
  if (!clean.length) return { kind: 'small' };

  const { s, w, h } = normalize(clean);
  if (w < L.minWidth || h < L.minHeight || w / h < L.minAspect || w / h > L.maxAspect) return { kind: 'small' };

  const ranked = templates.map(t => ({ ...t, error: shape(s, t.s) })).sort((a, b) => a.error - b.error);
  const best = ranked[0];
  if (best.error > L.maxShapeError) return { kind: 'unclear' };

  const opposite = ranked.find(t => t.digit === best.digit && t.mirror !== best.mirror);
  if (best.mirror && opposite.error - best.error < L.minMirrorMargin) return { kind: 'unclear' };

  const length = drawing => drawing.reduce((sum, stroke) => sum + strokeLength(stroke), 0);
  const ratio = length(s) / length(best.s);
  if (ratio < L.minLengthRatio || ratio > L.maxLengthRatio) return { kind: 'unclear' };

  return {
    kind: best.mirror ? 'mirror' : 'digit',
    digit: best.digit,
    proper: isProper(best.digit, s, best.s),
    error: best.error,
  };
}
