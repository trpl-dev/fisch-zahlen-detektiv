// Game flow, drawing pad input and UI. All DOM access lives here.
import { dist, recognize } from './recognizer.js';
import { fishData, fishSVG } from './fish.js';

const ROUNDS_PER_DIGIT = 5;
const DIGITS = [5, 6];
const POINTS = { proper: 10, properWithHelp: 8, shapeOnly: 6 };
const CAP_AFTER_ATTEMPTS = 2;   // from this many failed attempts on, at most POINTS.shapeOnly
const SKIP_AFTER_ATTEMPTS = 3;

/** Per digit: how to write it (pad guide in the 360x280 viewBox of #guide, and texts). */
const GUIDES = {
  5: {
    paths: [
      'M125 30 L120 118 C177 94 234 125 234 180 C234 235 173 267 117 228',
      'M125 30 H235',
    ],
    arrows: '<path d="M114 81 l6 12 7-11 M211 127 l12 4 -4-12 M174 24 l12 6 -12 6"/><text x="98" y="27">1</text><text x="133" y="20">2</text>',
    start: [125, 30],
    steps: '1: Nach unten und den Bauch. 2: Oben von links nach rechts.',
    correction: 'Erst nach unten und den Bauch, dann oben den Strich.',
  },
  6: {
    paths: [
      'M224 30 C157 43 112 102 112 175 C112 225 145 252 185 247 C252 240 254 163 212 144 C173 126 134 147 113 175',
    ],
    arrows: '<path d="M160 66 l-10 10 13-1 M105 162 l7 13 6-12 M227 164 l9 11 2-14"/><text x="233" y="28">1</text>',
    start: [224, 30],
    steps: 'Starte oben rechts und schreibe die 6 ohne Absetzen.',
    correction: 'Oben rechts starten und die 6 in einem Zug schreiben.',
  },
};

const $ = id => document.getElementById(id);
const canvas = $('ink');
const ctx = canvas.getContext('2d');

// Drawing state. Stroke points are CSS pixels relative to the canvas.
let strokes = [];
let active = null;      // stroke currently being drawn
let activeId = null;    // pointer id (number) or 'touch<identifier>' of that stroke
let size = { w: 0, h: 0 };

// Game state
let sequence = [];      // digit asked for in each round
let round = 0;
let score = 0;
let attempts = 0;       // failed attempts in the current round
let helpUsed = false;
let locked = false;     // round solved, pad frozen
let skippable = false;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------- drawing pad

function resize() {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  if (size.w === r.width && size.h === r.height) return;
  const dpr = Math.min(devicePixelRatio || 1, 3);
  if (size.w && size.h) {
    // keep existing ink in place when the pad changes size (e.g. rotation)
    strokes = strokes.map(s => s.map(p => [p[0] * r.width / size.w, p[1] * r.height / size.h]));
  }
  size = { w: r.width, h: r.height };
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function draw() {
  ctx.clearRect(0, 0, size.w, size.h);
  ctx.strokeStyle = '#164b62';
  ctx.fillStyle = '#164b62';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    if (!s.length) continue;
    ctx.beginPath();
    ctx.moveTo(...s[0]);
    for (const p of s.slice(1)) ctx.lineTo(...p);
    ctx.stroke();
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(...s[0], 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function point(e) {
  const r = canvas.getBoundingClientRect();
  return [
    Math.max(0, Math.min(r.width, e.clientX - r.left)),
    Math.max(0, Math.min(r.height, e.clientY - r.top)),
  ];
}

function beginInput(id, p) {
  if (locked || active !== null) return;
  activeId = id;
  active = [point(p)];
  strokes.push(active);
  draw();
}

function moveInput(id, p) {
  if (!active || activeId !== id) return;
  const q = point(p);
  if (dist(q, active.at(-1)) > 0.8) {
    active.push(q);
    draw();
  }
}

function finishInput(id, p) {
  if (activeId !== id) return;
  if (p) moveInput(id, p);
  active = null;
  activeId = null;
}

function clear() {
  if (typeof activeId === 'number' && canvas.hasPointerCapture(activeId)) canvas.releasePointerCapture(activeId);
  strokes = [];
  active = null;
  activeId = null;
  draw();
}

// Native touch events deliberately prevent browser scrolling, including iOS Safari.
// Touch is handled here only; the pointer handlers below ignore pointerType 'touch'.
canvas.addEventListener('touchstart', e => {
  if (e.cancelable) e.preventDefault();
  if (active === null) {
    const t = e.changedTouches[0];
    beginInput('touch' + t.identifier, t);
  }
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  if (e.cancelable) e.preventDefault();
  for (const t of e.changedTouches) moveInput('touch' + t.identifier, t);
}, { passive: false });
canvas.addEventListener('touchend', e => {
  if (e.cancelable) e.preventDefault();
  for (const t of e.changedTouches) finishInput('touch' + t.identifier, t);
}, { passive: false });
canvas.addEventListener('touchcancel', e => {
  for (const t of e.changedTouches) finishInput('touch' + t.identifier);
}, { passive: false });

// Mouse and pen
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || e.button > 0 || locked || active !== null) return;
  e.preventDefault();
  beginInput(e.pointerId, e);
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
}, { passive: false });
canvas.addEventListener('pointermove', e => {
  if (activeId !== e.pointerId) return;
  e.preventDefault();
  const events = e.getCoalescedEvents?.();
  for (const p of (events?.length ? events : [e])) moveInput(e.pointerId, p);
}, { passive: false });
canvas.addEventListener('pointerup', e => finishInput(e.pointerId, e));
canvas.addEventListener('pointercancel', e => finishInput(e.pointerId));
canvas.addEventListener('lostpointercapture', e => finishInput(e.pointerId));

// ------------------------------------------------------------------------- UI

function message(text, style = '') {
  $('message').textContent = text;
  $('message').className = 'message ' + style;
}

function showGuide(digit) {
  const g = GUIDES[digit];
  $('guideDigit').innerHTML =
    g.paths.map(p => `<path d="${p}" fill="none" stroke="#8ba9a5" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 13"/>`).join('')
    + `<g stroke="#087d70" stroke-width="2.5" fill="#087d70" font-size="17" font-weight="bold">${g.arrows}<circle cx="${g.start[0]}" cy="${g.start[1]}" r="5"/></g>`;
}

function setProgress(doneRounds) {
  $('progress').style.width = `${doneRounds * 100 / sequence.length}%`;
}

// ------------------------------------------------------------------ game flow

function start() {
  round = 0;
  score = 0;
  sequence = shuffle(DIGITS.flatMap(d => Array(ROUNDS_PER_DIGIT).fill(d)));
  $('score').textContent = 0;
  $('finish').classList.add('hidden');
  $('play').classList.remove('hidden');
  newRound();
}

function newRound() {
  attempts = 0;
  helpUsed = false;
  locked = false;
  skippable = false;
  clear();
  $('guideDigit').innerHTML = '';
  $('guideBtn').disabled = false;
  $('clearBtn').disabled = false;
  $('checkBtn').classList.remove('hidden');
  $('nextBtn').classList.add('hidden');
  $('nextBtn').textContent = 'Weiter →';
  $('round').textContent = `Runde ${round + 1} von ${sequence.length}`;
  setProgress(round);

  // one or two species per round
  const digit = sequence[round];
  const pool = shuffle([...fishData]).slice(0, Math.random() < .5 ? 1 : 2);
  const fish = Array.from({ length: digit }, (_, i) => pool[i % pool.length]);
  $('pond').innerHTML = shuffle(fish).map(f => fishSVG(f, Math.random() < .4)).join('');
  $('species').textContent = pool.map(f => f[0]).join(' und ');

  message('Schreibe mit dem Finger oder einem Stift.');
  requestAnimationFrame(resize);
}

function check() {
  if (locked || active !== null) return;
  const r = recognize(strokes);
  const digit = sequence[round];

  if (r.kind === 'small') {
    message('Schreibe eine große Zahl in das Feld.', 'hint');
    return;
  }

  if (r.kind === 'digit' && r.digit === digit) {
    let points = r.proper ? (helpUsed ? POINTS.properWithHelp : POINTS.proper) : POINTS.shapeOnly;
    if (attempts >= CAP_AFTER_ATTEMPTS) points = Math.min(points, POINTS.shapeOnly);
    score += points;
    $('score').textContent = score;
    locked = true;
    $('guideBtn').disabled = true;
    $('clearBtn').disabled = true;
    $('checkBtn').classList.add('hidden');
    $('nextBtn').classList.remove('hidden');
    $('nextBtn').textContent = 'Weiter →';
    setProgress(round + 1);
    if (r.proper) {
      message(`Super! Richtig gezählt und geschrieben. +${points} Punkte`, 'good');
    } else {
      showGuide(digit);
      message(`Die Zahl stimmt! +${points} Punkte. ${GUIDES[digit].correction}`, 'hint');
    }
    return;
  }

  attempts++;
  const text = r.kind === 'mirror'
    ? `Deine ${r.digit} ist spiegelverkehrt. Der Bauch soll nach rechts zeigen. Schau auf den Startpunkt!`
    : r.kind === 'digit'
      ? 'Zähle die Fische noch einmal. Welche Zahl passt?'
      : 'Diese Zahl kann ich noch nicht gut erkennen. Versuche es noch einmal, groß und langsam.';
  if (r.kind === 'mirror') {
    showGuide(digit);
    helpUsed = true;
  }
  if (attempts >= SKIP_AFTER_ATTEMPTS) {
    skippable = true;
    $('nextBtn').classList.remove('hidden');
    $('nextBtn').textContent = 'Überspringen';
  }
  message(text, 'hint');
}

function next() {
  if (!locked && !skippable) return;
  if (++round >= sequence.length) {
    finish();
    return;
  }
  newRound();
}

function finish() {
  const max = sequence.length * POINTS.proper;
  $('play').classList.add('hidden');
  $('finish').classList.remove('hidden');
  $('round').textContent = `Alle ${sequence.length} Runden geschafft`;
  setProgress(sequence.length);
  $('finalScore').textContent = `${score} / ${max}`;
  $('finalText').textContent = score >= .9 * max
    ? 'Fantastisch! Du bist ein echter Zahlen-Profi.'
    : score >= .65 * max
      ? 'Klasse! Deine Zahlen werden immer besser.'
      : 'Gut geübt! Beim nächsten Mal klappt es noch besser.';
}

$('clearBtn').onclick = () => {
  if (!locked) {
    clear();
    message('Versuche es noch einmal.');
  }
};
$('checkBtn').onclick = check;
$('nextBtn').onclick = next;
$('guideBtn').onclick = () => {
  if (!locked) {
    helpUsed = true;
    showGuide(sequence[round]);
    message(GUIDES[sequence[round]].steps);
  }
};
$('restartBtn').onclick = start;

new ResizeObserver(resize).observe($('pad'));
start();
