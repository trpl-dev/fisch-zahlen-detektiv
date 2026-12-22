// Original vector fish illustrations. Each species is drawn from a handful of traits
// (body profile, fins, colours, markings) that tell common freshwater fish apart.
// viewBox is 155 x 82; pond.js relies on that ratio.

const MID = 42;        // y of the body axis
const TAIL_ROOT = 122; // x where the body ends and the tail fin begins

/**
 * name     German name, shown in the album
 * nose     x of the snout tip
 * up/down  how far the back rises and the belly drops from the axis
 * peak     where the body is deepest, 0 = snout, 1 = tail root
 * snout    how long the head tapers (larger = pointier)
 * stem     half height of the tail root
 * dorsal   fins on the back: [from x, to x, height, 'soft' | 'spiny']
 * anal     fin under the tail end: [from x, to x, height]
 */
export const fishData = [
  {
    name: 'Flussbarsch', type: 'perch', nose: 12, up: 21, down: 17, peak: .4, snout: .14, stem: 5.5,
    back: '#55702f', flank: '#a9b257', belly: '#f1ecc6', fin: '#e2632b', dorsalFin: '#7f8d49',
    dorsal: [[42, 76, 15, 'spiny'], [80, 104, 11, 'soft']], anal: [92, 110, 10], tail: 'fork',
  },
  {
    name: 'Bachforelle', type: 'trout', nose: 9, up: 15, down: 15, peak: .42, snout: .2, stem: 6.5,
    back: '#6f5a2c', flank: '#c2a155', belly: '#f3e6b8', fin: '#b98f43', dorsalFin: '#8f7438',
    dorsal: [[58, 80, 12, 'soft']], adipose: true, anal: [94, 110, 9], tail: 'notch',
  },
  {
    name: 'Hecht', type: 'pike', nose: 3, up: 12, down: 11, peak: .5, snout: .36, stem: 5.5,
    back: '#4f6a34', flank: '#8fa253', belly: '#eef0c9', fin: '#a98a3e', dorsalFin: '#8c8a3f',
    dorsal: [[94, 114, 12, 'soft']], anal: [95, 114, 11], tail: 'fork', pelvicAt: 68,
  },
  {
    name: 'Rotfeder', type: 'rudd', nose: 13, up: 23, down: 22, peak: .45, snout: .13, stem: 5.5,
    back: '#6b7a55', flank: '#cfc98f', belly: '#f6f2d8', fin: '#d8452c', dorsalFin: '#c0603a',
    dorsal: [[66, 86, 13, 'soft']], anal: [88, 108, 11], tail: 'fork', scales: .5,
  },
  {
    name: 'Zander', type: 'zander', nose: 7, up: 15, down: 13, peak: .4, snout: .2, stem: 5,
    back: '#5c6d5c', flank: '#a9b59a', belly: '#f0f1de', fin: '#9aa08a', dorsalFin: '#869079',
    dorsal: [[44, 74, 14, 'spiny'], [78, 106, 11, 'soft']], anal: [92, 108, 9], tail: 'fork',
  },
  {
    name: 'Karpfen', type: 'carp', nose: 12, up: 25, down: 21, peak: .38, snout: .15, stem: 7.5,
    back: '#6c5226', flank: '#c39a4c', belly: '#f1dfa5', fin: '#a8672f', dorsalFin: '#84622f',
    dorsal: [[50, 106, 11, 'long']], anal: [96, 110, 10], tail: 'fork', scales: .85, barbels: 'short',
  },
  {
    name: 'Schleie', type: 'tench', nose: 11, up: 19, down: 19, peak: .45, snout: .15, stem: 9,
    back: '#3f5226', flank: '#7b8a3c', belly: '#d9cf7c', fin: '#4d5a33', dorsalFin: '#4d5a33',
    dorsal: [[62, 84, 14, 'round']], anal: [92, 108, 11], tail: 'round', eye: '#d9502e',
  },
  {
    name: 'Wels', type: 'catfish', nose: 4, up: 17, down: 16, peak: .2, snout: .08, stem: 4,
    back: '#3e4636', flank: '#737a5d', belly: '#e3e1c4', fin: '#5d644b', dorsalFin: '#5d644b',
    dorsal: [[46, 54, 8, 'round']], anal: [58, 121, 9], tail: 'round', barbels: 'long', pelvicAt: 50,
  },
  {
    name: 'Brasse', type: 'bream', nose: 14, up: 29, down: 24, peak: .46, snout: .12, stem: 5,
    back: '#5f6048', flank: '#b9b394', belly: '#eeebd6', fin: '#5c5b4c', dorsalFin: '#5c5b4c',
    dorsal: [[68, 84, 12, 'soft']], anal: [82, 112, 11], tail: 'fork', scales: .45,
  },
  {
    name: 'Regenbogenforelle', type: 'rainbow', nose: 9, up: 16, down: 15, peak: .42, snout: .2, stem: 6.5,
    back: '#56705f', flank: '#bfc9bd', belly: '#f4f4ea', fin: '#9aa79c', dorsalFin: '#7d8f82',
    dorsal: [[58, 80, 12, 'soft']], adipose: true, anal: [94, 110, 9], tail: 'notch',
  },
];

const n = v => Math.round(v * 10) / 10;
const points = list => list.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L');

/** Mix a hex colour with black (amount < 0) or white (amount > 0). */
function shade(hex, amount) {
  const target = amount < 0 ? 0 : 255;
  const f = Math.abs(amount);
  return '#' + [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(c + (target - c) * f).toString(16).padStart(2, '0');
  }).join('');
}

/** Distance of the back (dir -1) or belly (dir 1) from the axis at x. */
function profile(f, x, dir) {
  const t = Math.max(0, Math.min(1, (x - f.nose) / (TAIL_ROOT - f.nose)));
  const head = Math.min(1, t / f.snout) ** .55;                       // rounded snout
  const bump = Math.sin(Math.PI * t ** (Math.log(.5) / Math.log(f.peak))) ** .8;   // deepest at f.peak
  const depth = dir < 0 ? f.up : f.down;
  return head * (f.stem + (depth - f.stem) * bump);
}
const backY = (f, x) => MID - profile(f, x, -1);
const bellyY = (f, x) => MID + profile(f, x, 1);

function bodyPath(f) {
  const xs = Array.from({ length: 41 }, (_, i) => f.nose + (TAIL_ROOT - f.nose) * i / 40);
  return 'M' + points([...xs.map(x => [x, backY(f, x)]), ...xs.reverse().map(x => [x, bellyY(f, x)])]) + 'Z';
}

/** A fin standing on the back (side -1) or hanging from the belly (side 1). */
function fin(f, [from, to, height, kind = 'soft'], side) {
  const edge = side < 0 ? backY : bellyY;
  const base = x => edge(f, x) - side * 2;     // tucked a little into the body
  const tip = (x, h) => edge(f, x) + side * h;
  const w = to - from;
  let outline;
  if (kind === 'spiny') {
    // spikes joined by skin, highest near the front
    const spikes = 6;
    outline = [[from, base(from)]];
    for (let i = 0; i < spikes; i++) {
      const x = from + w * (i + .35) / spikes;
      const h = height * (1 - .55 * Math.abs(i - 1.5) / spikes * 1.6);
      outline.push([x + 2, tip(x + 2, h)], [x + w / spikes * .75, tip(x + w / spikes * .75, h * .72)]);
    }
    outline.push([to, base(to)]);
    return `<path d="M${points(outline)}Z"/>`;
  }
  if (kind === 'long') {
    // long, low fin with a taller front (carp)
    return `<path d="M${n(from)} ${n(base(from))} L${n(from + 4)} ${n(tip(from + 4, height * 1.35))} `
      + `Q${n(from + w * .3)} ${n(tip(from + w * .3, height * .6))} ${n(to)} ${n(tip(to, height * .55))} L${n(to + 1)} ${n(base(to))}Z"/>`;
  }
  if (kind === 'round') {
    return `<path d="M${n(from)} ${n(base(from))} Q${n(from + w * .15)} ${n(tip(from, height * 1.1))} ${n(from + w * .6)} ${n(tip(from + w * .6, height))} `
      + `Q${n(to + 3)} ${n(tip(to, height * .7))} ${n(to)} ${n(base(to))}Z"/>`;
  }
  if (side > 0) {
    // belly fins sweep backwards
    return `<path d="M${n(from)} ${n(base(from))} Q${n(from + w * .25)} ${n(tip(from + w * .25, height * .9))} ${n(to + 3)} ${n(tip(to + 3, height))} `
      + `Q${n(to + 1)} ${n(tip(to, height * .3))} ${n(to)} ${n(base(to))}Z"/>`;
  }
  // soft: steep front edge, slanting back
  return `<path d="M${n(from)} ${n(base(from))} L${n(from + w * .22)} ${n(tip(from + w * .22, height))} `
    + `Q${n(from + w * .7)} ${n(tip(from + w * .7, height * .75))} ${n(to + 2)} ${n(tip(to + 2, height * .42))} L${n(to)} ${n(base(to))}Z"/>`;
}

function tailFin(f) {
  const x = TAIL_ROOT - 4;
  const s = f.stem;
  if (f.tail === 'round') {
    if (f.type === 'catfish') {
      return `<path d="M${x} ${MID - s} Q136 ${MID - 11} 142 ${MID - 5} Q145 ${MID} 142 ${MID + 5} Q136 ${MID + 11} ${x} ${MID + s}Z"/>`;
    }
    // broad, almost straight edge (tench)
    return `<path d="M${x} ${MID - s} Q${x + 12} ${MID - 15} 147 ${MID - 16} Q151 ${MID} 147 ${MID + 16} Q${x + 12} ${MID + 15} ${x} ${MID + s}Z"/>`;
  }
  const span = f.tail === 'notch' ? 17 : 20;
  const notch = f.tail === 'notch' ? 143 : 136;
  return `<path d="M${x} ${MID - s} Q${x + 14} ${MID - span + 2} 151 ${MID - span} Q${notch + 3} ${MID - span * .4} ${notch} ${MID} `
    + `Q${notch + 3} ${MID + span * .4} 151 ${MID + span} Q${x + 14} ${MID + span - 2} ${x} ${MID + s}Z"/>`;
}

/** Fine lines that make a fin look like a fin. */
function rays(x1, y1, x2, y2, count, spread) {
  let d = '';
  for (let i = 0; i < count; i++) {
    const k = (i - (count - 1) / 2) * spread;
    d += `M${n(x1)} ${n(y1 + k * .25)} L${n(x2)} ${n(y2 + k)} `;
  }
  return `<path d="${d}" fill="none" stroke-width=".7" opacity=".45"/>`;
}

/** Species-specific pattern; drawn clipped to the body. */
function markings(f) {
  const L = TAIL_ROOT - f.nose;
  const at = t => f.nose + L * t;
  let out = '';
  if (f.scales) {
    let d = '';
    for (let row = 0, y = MID - f.up + 6; y < MID + f.down - 3; y += 6, row++) {
      for (let x = at(.3) + (row % 2) * 3.5; x < TAIL_ROOT - 4; x += 7) d += `M${n(x)} ${n(y - 3)} q4.5 3 0 6 `;
    }
    out += `<path d="${d}" fill="none" stroke="${shade(f.back, -.25)}" stroke-width=".8" opacity="${f.scales}"/>`;
  }
  if (f.type === 'perch' || f.type === 'zander') {
    // dark bars from the back, fading towards the belly
    const bars = f.type === 'perch' ? 6 : 8;
    for (let i = 0; i < bars; i++) {
      const x = at(.3 + .62 * i / (bars - 1));
      const top = backY(f, x) - 1;
      const reach = (f.up + f.down) * (f.type === 'perch' ? .62 : .45) * (i % 2 ? .8 : 1);
      const half = f.type === 'perch' ? 3.2 : 2.3;
      out += `<path d="M${n(x - half)} ${n(top)} L${n(x + half)} ${n(top)} L${n(x + .5)} ${n(top + reach)}Z" fill="${shade(f.back, -.55)}" opacity="${f.type === 'perch' ? .85 : .5}"/>`;
    }
  }
  if (f.type === 'rainbow') {
    out += `<path d="M${n(at(.2))} ${MID - 3} Q${n(at(.6))} ${MID - 6} ${TAIL_ROOT} ${MID - 2.5} L${TAIL_ROOT} ${MID + 2.5} Q${n(at(.6))} ${MID + 1} ${n(at(.2))} ${MID + 4}Z" fill="#e0708c" opacity=".7"/>`;
  }
  if (f.type === 'trout' || f.type === 'rainbow') {
    // dots; the brown trout has red ones with a pale ring
    const rows = 3;
    const columns = f.type === 'trout' ? 7 : 10;
    const lowest = f.down * (f.type === 'trout' ? .35 : .1);
    for (let i = 0; i < rows * columns; i++) {
      // staggered rows, a little irregular, so that no two dots touch
      const row = i % rows;
      const column = Math.floor(i / rows) + (row % 2) / 2 + ((i * 37) % 10 - 5) / 40;
      const x = at(.29 + column / columns * .66);
      const y = MID - f.up * .7 + (row + ((i * 53) % 10 - 5) / 30) / (rows - 1) * (f.up * .7 + lowest);
      const red = f.type === 'trout' && i % 4 === 1;
      if (red) out += `<circle cx="${n(x)}" cy="${n(y)}" r="2.6" fill="#f2dfae"/>`;
      out += `<circle cx="${n(x)}" cy="${n(y)}" r="${red ? 1.5 : f.type === 'trout' ? 1.6 : 1.1}" fill="${red ? '#c8372b' : '#2f2a20'}"/>`;
    }
  }
  if (f.type === 'pike') {
    // rows of pale oval spots
    for (let i = 0; i < 22; i++) {
      const x = at(.3 + ((i * 29) % 100) / 100 * .66);
      const y = MID - f.up * .6 + (i % 4) * (f.up + f.down) * .19;
      out += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="3.6" ry="1.7" fill="#eef0c2" opacity=".85" transform="rotate(${(i % 3 - 1) * 12} ${n(x)} ${n(y)})"/>`;
    }
  }
  if (f.type === 'catfish') {
    // dark marbling
    for (let i = 0; i < 16; i++) {
      const x = at(.22 + ((i * 41) % 100) / 100 * .75);
      const y = MID - f.up * .7 + ((i * 67) % 100) / 100 * (f.up + f.down) * .55;
      out += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${4 + i % 3 * 2}" ry="${2 + i % 2}" fill="${shade(f.back, -.45)}" opacity=".5" transform="rotate(${(i % 5 - 2) * 15} ${n(x)} ${n(y)})"/>`;
    }
  }
  return out;
}

function barbels(f) {
  const x = f.nose + 3;
  const d = f.barbels === 'long'
    ? `M${x} ${MID - 3} C${x - 9} ${MID - 16} ${x + 8} ${MID - 27} ${x + 24} ${MID - 28} `
      + `M${x + 1} ${MID + 4} q-2 12 9 19 M${x + 5} ${MID + 6} q2 9 11 13`
    : `M${x + 1} ${MID + 3} q-5 6 -8 5 M${x + 5} ${MID + 5} q-2 7 -6 8`;
  return `<path d="${d}" fill="none" stroke="${shade(f.back, -.35)}" stroke-width="${f.barbels === 'long' ? 1.6 : 1.3}" stroke-linecap="round"/>`;
}

/** SVG markup for one fish; flip makes it look to the right. */
export function fishSVG(f, flip) {
  const L = TAIL_ROOT - f.nose;
  const line = shade(f.back, -.5);
  const body = bodyPath(f);
  const id = `fish-${f.type}`;
  const headEnd = f.nose + L * (f.type === 'pike' ? .3 : f.type === 'catfish' ? .2 : .23);
  const eyeX = f.nose + L * (f.type === 'pike' ? .17 : .11);
  const eyeY = MID - profile(f, eyeX, -1) * .42;
  const eyeR = f.type === 'zander' ? 4.6 : f.type === 'catfish' ? 2.4 : 3.9;
  const pelvic = f.pelvicAt ?? f.nose + L * .48;
  const pectoral = headEnd + 3;
  const pectoralY = MID + f.down * .38;
  const mouthUp = f.type === 'rudd' ? -2.5 : f.type === 'bream' || f.type === 'carp' ? 2 : 0;

  return `<svg class="fish ${flip ? 'flip' : ''}" viewBox="0 0 155 82" role="img" aria-label="${f.name}">`
    + `<defs>`
    + `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f.back}"/><stop offset=".48" stop-color="${f.flank}"/><stop offset=".86" stop-color="${f.belly}"/></linearGradient>`
    + `<clipPath id="${id}-clip"><path d="${body}"/></clipPath>`
    + `</defs>`
    // fins behind the body
    + `<g fill="${f.fin}" stroke="${line}" stroke-width="1.2" stroke-linejoin="round">`
    + tailFin(f)
    + fin(f, f.anal, 1)
    + fin(f, [pelvic, pelvic + 11, 9, 'soft'], 1)
    + `</g>`
    + `<g stroke="${line}">${rays(TAIL_ROOT, MID, 146, MID, 5, f.tail === 'round' ? 4 : 7)}</g>`
    + `<g fill="${f.dorsalFin}" stroke="${line}" stroke-width="1.2" stroke-linejoin="round">`
    + f.dorsal.map(d => fin(f, d, -1)).join('')
    + (f.adipose ? `<path d="M100 ${n(backY(f, 100) + 1)} q4 -7 8 -4 l-1 ${n(backY(f, 107) - backY(f, 100) + 5)}Z"/>` : '')
    + `</g>`
    // body
    + `<path d="${body}" fill="url(#${id})" stroke="${line}" stroke-width="1.5" stroke-linejoin="round"/>`
    + `<g clip-path="url(#${id}-clip)">`
    + markings(f)
    // soft light along the flank, shadow under the belly
    + `<ellipse cx="${n(f.nose + L * .5)}" cy="${n(MID - f.up * .35)}" rx="${n(L * .38)}" ry="${n(f.up * .28)}" fill="#fff" opacity=".16"/>`
    + `<path d="M${n(headEnd)} ${n(MID + 1)} Q${n(f.nose + L * .6)} ${n(MID + 3)} ${TAIL_ROOT} ${MID}" fill="none" stroke="${line}" stroke-width=".7" opacity=".35"/>`
    + `</g>`
    // head: gill cover, mouth, eye
    + `<path d="M${n(headEnd)} ${n(backY(f, headEnd) + 4)} Q${n(headEnd + 6)} ${MID} ${n(headEnd - 1)} ${n(bellyY(f, headEnd) - 4)}" fill="none" stroke="${line}" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>`
    + `<path d="M${n(f.nose + .5)} ${n(MID + 1)} L${n(f.nose + L * (f.type === 'pike' ? .15 : .065))} ${n(MID + 1.5 + mouthUp)}" fill="none" stroke="${line}" stroke-width="1.3" stroke-linecap="round"/>`
    + `<circle cx="${n(eyeX)}" cy="${n(eyeY)}" r="${eyeR}" fill="${f.eye ?? '#f6e7a6'}" stroke="${line}" stroke-width="1"/>`
    + `<circle cx="${n(eyeX - .4)}" cy="${n(eyeY)}" r="${n(eyeR * .52)}" fill="#14201c"/>`
    + `<circle cx="${n(eyeX - 1.1)}" cy="${n(eyeY - 1)}" r="${n(eyeR * .2)}" fill="#fff"/>`
    // pectoral fin on top of the body
    + `<path d="M${n(pectoral)} ${n(pectoralY - 3)} Q${n(pectoral + 13)} ${n(pectoralY - 3)} ${n(pectoral + 15)} ${n(pectoralY + 6)} Q${n(pectoral + 5)} ${n(pectoralY + 7)} ${n(pectoral)} ${n(pectoralY - 3)}Z" fill="${f.fin}" stroke="${line}" stroke-width="1" stroke-linejoin="round" opacity=".95"/>`
    + (f.barbels ? barbels(f) : '')
    + `</svg>`;
}
