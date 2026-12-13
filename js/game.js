// Game flow, drawing pad input and UI. All DOM access lives here and in guide.js.
import { dist, recognize } from './recognizer.js';
import { fishData, fishSVG } from './fish.js';
import { arrange, fishHeight } from './pond.js';
import { guideMarkup, playGuide } from './guide.js';
import { playSound, say } from './audio.js';
import * as store from './store.js';

const DIGITS = [5, 6];          // the digits that are asked for
const ROUNDS = 10;
const POINTS = { proper: 10, properWithHelp: 8, shapeOnly: 6 };
const CAP_AFTER_ATTEMPTS = 2;   // from this many failed attempts on, at most POINTS.shapeOnly
const SKIP_AFTER_ATTEMPTS = 3;
const INK = '#164b62';
const STALE_INK = '#b7c8cb';

const $ = id => document.getElementById(id);
const canvas = $('ink');
const ctx = canvas.getContext('2d');
const state = store.load(localStorage);
const settings = state.settings;
const recording = new URLSearchParams(location.search).has('record');
const samples = [];

// Drawing state. Stroke points are CSS pixels relative to the canvas.
let strokes = [];
let active = null;      // stroke currently being drawn
let activeId = null;    // pointer id (number) or 'touch<identifier>' of that stroke
let stale = false;      // ink of a failed attempt: shown pale, replaced by the next stroke
let size = { w: 0, h: 0 };

// Game state
let sequence = [];      // digit asked for in each round
let round = 0;
let score = 0;
let attempts = 0;       // failed attempts in the current round
let helpUsed = false;
let locked = false;     // round solved, pad frozen
let skippable = false;
let species = [];       // fish in the current pond
let caught = new Set(); // species collected in this game
let stopGuide = () => {};

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** ROUNDS digits, every digit equally often, never the same order twice in a row. */
function makeSequence() {
  const out = [];
  while (out.length < ROUNDS) out.push(...shuffle([...DIGITS]));
  return shuffle(out.slice(0, ROUNDS));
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
  ctx.strokeStyle = ctx.fillStyle = stale ? STALE_INK : INK;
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
  if (stale) {
    // a new attempt replaces the failed one
    strokes = [];
    stale = false;
  }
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
  stale = false;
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
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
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

/** Show a hint; `spoken` is read aloud (defaults to the text without points). */
function message(text, style = '', spoken = text) {
  $('message').textContent = text;
  $('message').className = 'message ' + style;
  if (settings.speech && spoken) say(spoken);
}

const sound = name => { if (settings.sound) playSound(name); };

function showGuide(digit, animate = true) {
  stopGuide();
  $('guideDigit').innerHTML = guideMarkup(digit);
  stopGuide = animate ? playGuide($('guideDigit'), digit) : () => {};
}

function hideGuide() {
  stopGuide();
  $('guideDigit').innerHTML = '';
}

function setProgress(doneRounds) {
  $('progress').style.width = `${doneRounds * 100 / sequence.length}%`;
}

/** Replay a CSS animation that is tied to a class. */
function animate(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

const PLANTS = '<svg class="plants" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">'
  + '<path class="weed" d="M8 100 C2 80 14 68 7 48 C16 66 12 82 14 100Z"/>'
  + '<path class="weed slow" d="M20 100 C16 86 25 78 21 64 C28 78 24 88 26 100Z"/>'
  + '<path class="weed" d="M186 100 C181 82 192 70 187 54 C195 70 190 84 193 100Z"/>'
  + '<path class="weed slow" d="M172 100 C169 90 176 84 173 74 C179 84 176 92 178 100Z"/>'
  + '</svg>';
const BUBBLES = [12, 31, 58, 77, 90]
  .map((left, i) => `<i class="bubble" style="left:${left}%;animation-delay:${-i * 2.3}s;animation-duration:${9 + i * 1.7}s"></i>`)
  .join('');

function fillPond(count) {
  // one or two species per round
  const pool = shuffle([...fishData]).slice(0, Math.random() < .5 ? 1 : 2);
  species = pool.map(f => f[0]);
  const fish = shuffle(Array.from({ length: count }, (_, i) => pool[i % pool.length]));
  const { width, positions } = arrange(count);
  const pond = $('pond');
  pond.classList.remove('happy');
  pond.innerHTML = PLANTS + BUBBLES + positions.map((p, i) =>
    `<div class="swimmer" style="left:${p.x * 100}%;top:${p.y * 100}%;width:${width * 100}%;height:${fishHeight(width) * 100}%">`
    + `<div class="bob" style="animation-delay:${-Math.random() * 4}s;animation-duration:${3 + Math.random() * 2}s">`
    + fishSVG(fish[i], Math.random() < .4)
    + '</div></div>').join('');
}

// ------------------------------------------------------------------ game flow

function start() {
  round = 0;
  score = 0;
  caught = new Set();
  sequence = makeSequence();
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
  hideGuide();
  $('guideBtn').disabled = false;
  $('clearBtn').disabled = false;
  $('checkBtn').classList.remove('hidden');
  $('nextBtn').classList.add('hidden');
  $('nextBtn').setAttribute('aria-label', 'Weiter');
  $('round').textContent = `${round + 1} / ${sequence.length}`;
  $('round').setAttribute('aria-label', `Runde ${round + 1} von ${sequence.length}`);
  setProgress(round);
  fillPond(sequence[round]);
  $('message').textContent = '';
  $('message').className = 'message';
  if (settings.level === 'trace') showGuide(sequence[round]);
  requestAnimationFrame(resize);
}

function outcomeOf(result, digit) {
  if (result.kind === 'digit' && result.digit === digit) return result.proper ? 'proper' : 'shape';
  if (result.kind === 'mirror') return 'mirror';
  return result.kind === 'digit' ? 'wrong' : 'unclear';
}

function check() {
  if (locked || active !== null || stale) return;
  const digit = sequence[round];
  const result = recognize(strokes, digit);

  if (result.kind === 'small') {
    message('Schreibe größer!', 'hint');
    return;
  }

  const outcome = outcomeOf(result, digit);
  store.recordAttempt(state, digit, outcome);
  if (recording) {
    samples.push({ expected: digit, outcome, pad: [Math.round(size.w), Math.round(size.h)], strokes: strokes.map(s => s.map(p => p.map(v => Math.round(v * 10) / 10))) });
    $('recordCount').textContent = samples.length;
  }

  if (outcome === 'proper' || outcome === 'shape') {
    let points = outcome === 'proper' ? (helpUsed ? POINTS.properWithHelp : POINTS.proper) : POINTS.shapeOnly;
    if (attempts >= CAP_AFTER_ATTEMPTS) points = Math.min(points, POINTS.shapeOnly);
    score += points;
    $('score').textContent = score;
    animate($('scoreBox'), 'pulse');
    locked = true;
    $('guideBtn').disabled = true;
    $('clearBtn').disabled = true;
    $('checkBtn').classList.add('hidden');
    $('nextBtn').classList.remove('hidden');
    setProgress(round + 1);
    animate($('pond'), 'happy');
    if (outcome === 'proper') {
      // well written: the fish of this pond go into the album
      store.collect(state, species).forEach(name => caught.add(name));
      sound('great');
      message(`Super! +${points}`, 'good', 'Super!');
    } else {
      showGuide(digit);
      sound('good');
      message(`Richtig! +${points} – Schau auf die Pfeile.`, 'hint', 'Richtig! Schau auf die Pfeile.');
    }
    store.save(localStorage, state);
    return;
  }

  attempts++;
  stale = true;
  draw();
  animate($('pad'), 'shake');
  sound('nope');
  if (outcome === 'mirror' || attempts >= CAP_AFTER_ATTEMPTS) {
    // show how it is written; after two misses always, so the child can trace it
    showGuide(digit);
    helpUsed = true;
  }
  if (attempts >= SKIP_AFTER_ATTEMPTS) {
    skippable = true;
    $('nextBtn').classList.remove('hidden');
    $('nextBtn').setAttribute('aria-label', 'Überspringen');
  }
  message({
    mirror: 'Spiegelverkehrt! Schau auf die Pfeile.',
    wrong: 'Zähle noch einmal!',
    unclear: 'Noch einmal – groß und langsam.',
  }[outcome], 'hint');
  store.save(localStorage, state);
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
  const stars = score >= .9 * max ? 3 : score >= .65 * max ? 2 : 1;
  const isBest = store.recordGame(state, score);
  store.save(localStorage, state);
  hideGuide();
  window.speechSynthesis?.cancel();
  $('play').classList.add('hidden');
  $('finish').classList.remove('hidden');
  $('round').textContent = `${sequence.length} / ${sequence.length}`;
  setProgress(sequence.length);
  $('finalScore').textContent = '⭐'.repeat(stars);
  $('finalScore').setAttribute('aria-label', `${stars} von 3 Sternen`);
  $('finalText').textContent = `${score} / ${max}${isBest && state.games > 1 ? ' 🏆' : ''}`;
  $('album').innerHTML = fishData.map(f => {
    const cls = caught.has(f[0]) ? 'new' : state.album[f[0]] ? '' : 'missing';
    const label = state.album[f[0]] ? f[0] : 'Noch nicht gefangen';
    return `<div class="${cls}" title="${label}">${fishSVG(f, false)}</div>`;
  }).join('');
  sound('fanfare');
  renderParents();
}

// --------------------------------------------------------------- parents' area

const OUTCOME_COLUMNS = ['proper', 'shape', 'mirror', 'wrong', 'unclear'];

function renderParents() {
  for (const input of document.querySelectorAll('input[name=level]')) input.checked = input.value === settings.level;
  $('optSound').checked = settings.sound;
  $('optSpeech').checked = settings.speech;
  $('statsBody').innerHTML = DIGITS.map(d => {
    const row = state.digits[d] ?? {};
    return `<tr><th scope="row">${d}</th>${OUTCOME_COLUMNS.map(o => `<td>${row[o] ?? 0}</td>`).join('')}</tr>`;
  }).join('');
  $('statsSummary').textContent = `Spiele: ${state.games} · Bestwert: ${state.best}`;
  document.body.classList.toggle('pro', settings.level === 'pro');
}

for (const input of document.querySelectorAll('input[name=level]')) {
  input.onchange = () => {
    settings.level = input.value;
    store.save(localStorage, state);
    renderParents();
    start();
  };
}
$('optSound').onchange = e => { settings.sound = e.target.checked; store.save(localStorage, state); };
$('optSpeech').onchange = e => {
  settings.speech = e.target.checked;
  if (!settings.speech) window.speechSynthesis?.cancel();
  store.save(localStorage, state);
};
$('resetBtn').onclick = () => {
  if (!confirm('Fortschritt und Fischalbum löschen?')) return;
  store.resetProgress(state);
  store.save(localStorage, state);
  renderParents();
};
$('parents').addEventListener('toggle', renderParents);

if (recording) {
  $('recordBox').classList.remove('hidden');
  $('exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(samples)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `schrift-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
}

// --------------------------------------------------------------------- buttons

$('clearBtn').onclick = () => {
  if (locked) return;
  clear();
  sound('pop');
  $('message').textContent = '';
  $('message').className = 'message';
};
$('checkBtn').onclick = check;
$('nextBtn').onclick = next;
$('guideBtn').onclick = () => {
  if (locked) return;
  if (settings.level !== 'trace') helpUsed = true;
  showGuide(sequence[round]);
  message('Folge den Pfeilen.');
};
$('restartBtn').onclick = start;

new ResizeObserver(resize).observe($('pad'));
renderParents();
start();

// Offline use and "add to home screen"
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
