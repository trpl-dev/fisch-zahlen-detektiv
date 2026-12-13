// Writing guide: dotted digit with start point, arrows and stroke numbers, built
// from the same template the recognizer checks against. Coordinates are the
// 360x280 viewBox of #guide.
import { taughtVariant } from './templates.js';
import { realStrokes, resample, strokeLength, dist } from './recognizer.js';

const BOX = { top: 32, height: 216, centerX: 180, centerY: 140 };
const COLOR = '#087d70';

/** Strokes of the taught way to write the digit, in viewBox coordinates. */
export function guideStrokes(digit) {
  const variant = taughtVariant(digit);
  const width = (variant.aspect ?? .62) * BOX.height;
  const strokes = realStrokes(variant).map(s => s.map(p => [p[0] * BOX.height, p[1] * BOX.height]));
  const xs = strokes.flat().map(p => p[0]);
  const ys = strokes.flat().map(p => p[1]);
  const dx = BOX.centerX - (Math.min(...xs) + Math.max(...xs)) / 2;
  const dy = BOX.top - Math.min(...ys);
  return { width, strokes: strokes.map(s => s.map(p => [p[0] + dx, p[1] + dy])) };
}

const fmt = n => n.toFixed(1);
const pathOf = stroke => 'M' + stroke.map(p => `${fmt(p[0])} ${fmt(p[1])}`).join(' L');

/** Unit direction of the stroke around sample i. */
function direction(samples, i) {
  const a = samples[Math.max(0, i - 1)];
  const b = samples[Math.min(samples.length - 1, i + 1)];
  const d = dist(a, b) || 1;
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
}

function arrowHead([x, y], [ux, uy]) {
  const tip = [x + ux * 9, y + uy * 9];
  const left = [x - ux * 5 - uy * 7, y - uy * 5 + ux * 7];
  const right = [x - ux * 5 + uy * 7, y - uy * 5 - ux * 7];
  return `<path d="M${[tip, left, right].map(p => p.map(fmt).join(' ')).join(' L')}Z"/>`;
}

/** SVG markup of the static guide. */
export function guideMarkup(digit) {
  const { strokes } = guideStrokes(digit);
  let dots = '';
  let marks = '';
  strokes.forEach((stroke, n) => {
    dots += `<path d="${pathOf(stroke)}" fill="none" stroke="#6f918d" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 13"/>`;
    const samples = resample(stroke, 41);
    const long = strokeLength(stroke) > 260;
    for (const at of long ? [.22, .5, .8] : [.55]) {
      const i = Math.round(at * 40);
      marks += arrowHead(samples[i], direction(samples, i));
    }
    if (strokes.length > 1) {
      // number next to the beginning of the stroke, on the side facing away from the digit
      const [ux, uy] = direction(samples, 2);
      const base = [stroke[0][0] + ux * 20, stroke[0][1] + uy * 20];
      const side = (base[0] - BOX.centerX) * -uy + (base[1] - BOX.centerY) * ux >= 0 ? 1 : -1;
      marks += `<text x="${fmt(base[0] - uy * 17 * side)}" y="${fmt(base[1] + ux * 17 * side + 6)}" text-anchor="middle">${n + 1}</text>`;
    }
  });
  const [sx, sy] = strokes[0][0];
  return dots
    + `<g fill="${COLOR}" font-size="18" font-weight="bold">${marks}<circle cx="${fmt(sx)}" cy="${fmt(sy)}" r="7"/></g>`;
}

/**
 * Show a pen writing the digit into the SVG group. Returns a function that stops it.
 * Without motion (prefers-reduced-motion) nothing is animated.
 */
export function playGuide(group, digit) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const NS = 'http://www.w3.org/2000/svg';
  const SPEED = 240;    // viewBox units per second
  const PAUSE = 350;    // ms before each stroke

  let time = 0;
  const strokes = guideStrokes(digit).strokes.map(stroke => {
    const duration = strokeLength(stroke) / SPEED * 1000;
    const start = time + PAUSE;
    time = start + duration;
    const trail = document.createElementNS(NS, 'polyline');
    trail.setAttribute('class', 'trail');
    group.append(trail);
    return { points: resample(stroke, Math.max(2, Math.round(strokeLength(stroke) / 4))), start, duration, trail };
  });
  const pen = document.createElementNS(NS, 'circle');
  pen.setAttribute('class', 'pen');
  pen.setAttribute('r', 11);
  group.append(pen);

  let frame = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    pen.remove();
    strokes.forEach(s => s.trail.remove());
  };
  const begin = performance.now();
  const tick = now => {
    if (stopped) return;
    const elapsed = now - begin;
    let current = strokes[0];
    for (const s of strokes) {
      const done = Math.max(0, Math.min(1, (elapsed - s.start) / s.duration));
      s.upTo = Math.round(done * (s.points.length - 1));
      s.trail.setAttribute('points', done > 0 ? s.points.slice(0, s.upTo + 1).map(p => p.map(fmt).join(',')).join(' ') : '');
      if (elapsed >= s.start - PAUSE) current = s;
    }
    pen.setAttribute('cx', fmt(current.points[current.upTo][0]));
    pen.setAttribute('cy', fmt(current.points[current.upTo][1]));
    if (elapsed < time + 400) frame = requestAnimationFrame(tick);
    else stop();
  };
  frame = requestAnimationFrame(tick);
  return stop;
}
