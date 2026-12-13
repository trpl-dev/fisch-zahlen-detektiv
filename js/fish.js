// Original vector fish illustrations; traits distinguish common freshwater species.

/** [German name, body colour, belly colour, type] */
export const fishData = [
  ['Flussbarsch', '#81994e', '#d6cf90', 'perch'],
  ['Bachforelle', '#a38d54', '#e8d5a5', 'trout'],
  ['Hecht', '#748c4b', '#d3d9a1', 'pike'],
  ['Rotfeder', '#a3acaa', '#e5e9d8', 'rudd'],
  ['Zander', '#8c9d8f', '#dce2c9', 'zander'],
  ['Karpfen', '#9c804e', '#e1c68b', 'carp'],
];

const OUTLINE = '#344e46';

/** Species-specific body pattern. */
function markings(type, top) {
  let marks = '';
  if (type === 'perch' || type === 'zander') {
    // dark vertical bars
    for (let x = 45; x < 105; x += 14) {
      marks += `<path d="M${x} ${top + 5} l-5 24 6 10 5-30z" fill="#344c39" opacity=".8"/>`;
    }
  }
  if (type === 'trout') {
    // red and dark dots
    for (let i = 0; i < 15; i++) {
      const x = 38 + (i * 17) % 75;
      const y = 27 + (i * 11) % 25;
      marks += `<circle cx="${x}" cy="${y}" r="2.4" fill="${i % 3 === 0 ? '#b84033' : '#49463a'}"/>`;
    }
  }
  if (type === 'pike') {
    // light oval spots
    for (let i = 0; i < 12; i++) {
      marks += `<ellipse cx="${43 + (i * 19) % 72}" cy="${34 + (i * 7) % 15}" rx="4" ry="2" fill="#e6dfaa"/>`;
    }
  }
  if (type === 'carp' || type === 'rudd') {
    // scales
    for (let x = 45; x < 113; x += 12) {
      for (let y = 27; y < 58; y += 10) {
        marks += `<path d="M${x} ${y} q8 4 0 8" stroke="#6c785e" stroke-width=".8" fill="none" opacity=".6"/>`;
      }
    }
  }
  return marks;
}

/** SVG markup for one fish; flip makes it look to the right. */
export function fishSVG(fish, flip) {
  const [name, body, belly, type] = fish;
  const slim = type === 'pike';
  const deep = type === 'carp' || type === 'rudd';
  const spiny = type === 'perch' || type === 'zander';
  const top = slim ? 29 : deep ? 12 : 19;
  const bot = slim ? 53 : deep ? 69 : 62;
  const nose = slim ? 3 : 12;
  const fin = type === 'perch' || type === 'rudd' ? '#d36b38' : body;
  const dorsal = spiny ? 'L53 5 L58 12 L63 2 L68 12 L73 5 L82 17 L94 13 L105 26' : 'Q76 0 100 25';
  const barbels = type === 'carp'
    ? '<path d="M16 45 q-7 10 -12 7 M19 46 q-4 12 -9 11" stroke="#63503a" stroke-width="1.5" fill="none"/>'
    : '';

  return `<svg class="fish ${flip ? 'flip' : ''}" viewBox="0 0 155 82" role="img" aria-label="${name}">`
    // tail fin
    + `<path d="M117 37 L149 19 L143 41 L150 62 L117 46Z" fill="${fin}" stroke="${OUTLINE}" stroke-width="1.5"/>`
    // dorsal fin
    + `<path d="M49 ${top + 9} ${dorsal}Z" fill="${body}" stroke="${OUTLINE}" stroke-width="1.4"/>`
    // pelvic and anal fins
    + `<path d="M65 ${bot - 6} L80 77 L94 ${bot - 4} M99 ${bot - 8} L111 72 L119 ${bot - 11}" fill="${fin}" stroke="${OUTLINE}" stroke-width="1.3"/>`
    // body
    + `<path d="M${nose} 41 Q24 ${top} 66 ${top} Q102 ${top} 125 40 Q105 ${bot} 67 ${bot} Q28 ${bot} ${nose} 41Z" fill="${body}" stroke="${OUTLINE}" stroke-width="1.7"/>`
    // belly
    + `<path d="M19 44 Q63 51 115 45 Q96 ${bot - 1} 67 ${bot - 1} Q32 ${bot - 1} 19 44" fill="${belly}" opacity=".9"/>`
    + markings(type, top)
    // gill cover and mouth
    + `<path d="M40 23 Q49 40 39 56 M13 43 L25 43" fill="none" stroke="${OUTLINE}" stroke-width="1.4"/>`
    // pectoral fin
    + `<path d="M45 45 Q62 39 69 57 Q52 61 45 45" fill="${fin}" stroke="${OUTLINE}" stroke-width="1.1"/>`
    // eye
    + `<circle cx="29" cy="35" r="5" fill="#fff6c9" stroke="#354a42"/><circle cx="28" cy="35" r="2.6" fill="#172e30"/>`
    + barbels
    + `</svg>`;
}
