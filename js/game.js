// Game flow, drawing pad input and UI. All DOM access lives here and in guide.js.
import { dist, recognize } from './recognizer.js';
import { fishData, fishSVG } from './fish.js';
import { arrange, fishHeight } from './pond.js';
import { guideMarkup, playGuide } from './guide.js';
import { playSound, say } from './audio.js';
import { makeSequence } from './practice.js';
import * as store from './store.js';

const ROUNDS = 10;
const POINTS = { proper: 10, properWithHelp: 8, shapeOnly: 6 };
const CAP_AFTER_ATTEMPTS = 2;   // from this many failed attempts on, at most POINTS.shapeOnly
const SKIP_AFTER_ATTEMPTS = 3;
const WRITING_FROM = 12;        // px a touch has to move to be writing; a resting palm does not
const SHOWN_SAMPLES = 8;        // attempts a parent can pick from
const NEXT_DELAY = 400;         // ms before → reacts; it appears where ✓ was just tapped
const INKS = {
  light: { ink: '#164b62', stale: '#b7c8cb' },   // on a light pad
  dark: { ink: '#e6f5f6', stale: '#587177' },    // on a dark pad
};

const $ = id => document.getElementById(id);
const canvas = $('ink');
const pad = $('pad');
const ctx = canvas.getContext('2d');
// Reading localStorage throws when the browser blocks it; the game then plays without saving.
let storage = null;
try { storage = localStorage; } catch { /* blocked */ }
const state = store.load(storage);
const settings = state.settings;
const samples = store.loadSamples(storage);

// Drawing state. Stroke points are CSS pixels relative to the canvas.
let strokes = [];
let active = null;      // stroke currently being drawn
let activeId = null;    // pointer id (number) or 'touch<identifier>' of that stroke
let waiting = [];       // other touches that may turn out to be the writing one: { id, points }
let stale = false;      // ink of a judged attempt: shown pale, replaced by the next stroke
let inks = INKS.light;
let size = { w: 0, h: 0 };

// Game state
let sequence = [];      // digit asked for in each round
let round = 0;
let score = 0;
let attempts = 0;       // failed attempts in the current round
let helpUsed = false;
let locked = false;     // round solved, pad frozen
let passable = false;   // the child may move on although the round is still open
let roundPoints = 0;    // points already given in this round
let stopGuide = () => {};
let nextTimer = 0;
let lastLayout = '';
let pickedAttempt = null;   // sample picked in the parents' area; otherwise the last one
let inkMove = null;     // running animation of moveInk()
let updateReady = false;    // a newer version is on the server
let counting = [];      // running animations of countAlong()

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick the ink to contrast with the pad as it is really shown. The canvas does not
 * follow CSS, and some browsers darken pages on their own.
 */
function refreshInk() {
  const [r, g, b] = (getComputedStyle($('pad')).backgroundColor.match(/[\d.]+/g) ?? [255, 255, 255]).map(Number);
  inks = (r * 299 + g * 587 + b * 114) / 1000 < 128 ? INKS.dark : INKS.light;
}

// ---------------------------------------------------------------- drawing pad

function resize() {
  inkMove?.cancel();    // it would change the measured size
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  if (size.w === r.width && size.h === r.height) return;
  const dpr = Math.min(devicePixelRatio || 1, 3);
  if (size.w && size.h) {
    // keep existing ink in place when the pad changes size (e.g. rotation)
    strokes = strokes.map(s => s.map(p => [p[0] * r.width / size.w, p[1] * r.height / size.h]));
  }
  size = { w: r.width, h: r.height };
  // the guide is stretched to the pad (for the lines); undo that for the digit
  const k = (r.height / 280) / (r.width / 360);
  $('guideDigit').setAttribute('transform', `translate(180 0) scale(${k} 1) translate(-180 0)`);
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  refreshInk();
  draw();
}

function draw() {
  $('pad').classList.toggle('stale', stale);   // puts the guide on top of judged ink
  ctx.clearRect(0, 0, size.w, size.h);
  ctx.strokeStyle = ctx.fillStyle = stale ? inks.stale : inks.ink;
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
  stopGuide();          // the pen makes way for the child
  inkMove?.cancel();    // before point(): it moves the canvas
  if (stale) {
    // a new attempt replaces the one that was judged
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

// The hand often rests on the pad before the finger or pen touches it. So among several
// touches the first one that really moves is the writing one. Strokes from pointer events
// (mouse, pen; numeric id) are left alone.
const resting = points => points.every(p => dist(p, points[0]) < WRITING_FROM);

function takeOver(other) {
  stopGuide();
  if (active) strokes.pop();
  activeId = other.id;
  active = other.points;
  strokes.push(active);
  waiting = waiting.filter(w => w !== other);
  draw();
}

/** A palm that rests on the pad must not block the buttons. */
function dropResting() {
  if (!active || typeof activeId === 'number' || !resting(active)) return;
  strokes.pop();
  active = null;
  activeId = null;
  waiting = [];
  draw();
}

function clear() {
  inkMove?.cancel();
  waiting = [];
  if (typeof activeId === 'number' && pad.hasPointerCapture(activeId)) pad.releasePointerCapture(activeId);
  strokes = [];
  active = null;
  activeId = null;
  stale = false;
  draw();
}

// Native touch events deliberately prevent browser scrolling, including iOS Safari.
// The pad listens, not the canvas: moveInk() moves that one away from under the finger.
// Touch is handled here only; the pointer handlers below ignore pointerType 'touch'.
pad.addEventListener('touchstart', e => {
  if (e.cancelable) e.preventDefault();
  for (const t of e.changedTouches) {
    const id = 'touch' + t.identifier;
    if (active === null) beginInput(id, t);
    else if (typeof activeId === 'number') continue;
    else if (t.touchType === 'stylus') takeOver({ id, points: [point(t)] });
    else if (resting(active)) waiting.push({ id, points: [point(t)] });
  }
}, { passive: false });
pad.addEventListener('touchmove', e => {
  if (e.cancelable) e.preventDefault();
  for (const t of e.changedTouches) {
    const id = 'touch' + t.identifier;
    moveInput(id, t);
    const other = waiting.find(w => w.id === id);
    if (other) {
      other.points.push(point(t));
      if (!resting(other.points)) takeOver(other);
    }
    if (active && !resting(active)) waiting = [];
  }
}, { passive: false });
function endTouch(id, t) {
  waiting = waiting.filter(w => w.id !== id);
  // the palm leaves first: carry on with the finger
  if (activeId === id && waiting.length && resting(active)) takeOver(waiting[0]);
  else finishInput(id, t);
}
pad.addEventListener('touchend', e => {
  if (e.cancelable) e.preventDefault();
  for (const t of e.changedTouches) endTouch('touch' + t.identifier, t);
}, { passive: false });
pad.addEventListener('touchcancel', e => {
  for (const t of e.changedTouches) endTouch('touch' + t.identifier);
}, { passive: false });

// Mouse and pen
pad.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || e.button > 0 || locked || active !== null) return;
  e.preventDefault();
  beginInput(e.pointerId, e);
  try { pad.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
}, { passive: false });
pad.addEventListener('pointermove', e => {
  if (activeId !== e.pointerId) return;
  e.preventDefault();
  const events = e.getCoalescedEvents?.();
  for (const p of (events?.length ? events : [e])) moveInput(e.pointerId, p);
}, { passive: false });
pad.addEventListener('pointerup', e => finishInput(e.pointerId, e));
pad.addEventListener('pointercancel', e => finishInput(e.pointerId));
pad.addEventListener('lostpointercapture', e => finishInput(e.pointerId));

// ------------------------------------------------------------------------- UI

const TASK = 'Schreibe die Zahl!';

/** Show a hint above the pad; `spoken` is read aloud (defaults to the text). */
function message(text, style = '', spoken = text) {
  $('message').textContent = text;
  $('message').className = 'message ' + style;
  if (settings.speech && spoken) say(spoken);
}

/** Back to the plain task, without reading it aloud again. */
function resetMessage() {
  $('message').textContent = TASK;
  $('message').className = 'message';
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
  const fish = shuffle(Array.from({ length: count }, (_, i) => pool[i % pool.length]));
  // not the same picture twice in a row
  let layout = arrange(count);
  for (let tries = 0; tries < 20 && layout.kind === lastLayout; tries++) layout = arrange(count);
  lastLayout = layout.kind;
  const { width, positions } = layout;
  const pond = $('pond');
  pond.classList.remove('happy');
  pond.innerHTML = PLANTS + BUBBLES + positions.map((p, i) =>
    `<div class="swimmer" style="left:${p.x * 100}%;top:${p.y * 100}%;width:${width * 100}%;height:${fishHeight(width) * 100}%">`
    + `<div class="bob" style="animation-delay:${-Math.random() * 4}s;animation-duration:${3 + Math.random() * 2}s">`
    + fishSVG(fish[i], Math.random() < .4)
    + '</div></div>').join('');
}

/** Count the fish out: they swell one after the other. */
function countAlong() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  counting.forEach(animation => animation.cancel());
  counting = [...document.querySelectorAll('#pond .bob')].map((fish, i) =>
    fish.animate([{ scale: 1 }, { scale: 1.35 }, { scale: 1 }], { duration: 600, delay: 700 + i * 700 }));
}

/** Act a hint out with the child's own ink: it grows, or turns over onto the guide. */
function moveInk(hint) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const xs = strokes.flat().map(p => p[0]);
  const ys = strokes.flat().map(p => p[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (hint === 'mirror') {
    const shift = (left + right) / 2 - size.w / 2;
    inkMove = canvas.animate([{ transform: 'none' }, { transform: `translateX(${shift}px) scaleX(-1)` }],
      { duration: 700, delay: 500, easing: 'ease-in-out', fill: 'forwards' });
    return;
  }
  const k = Math.min(4, size.h * .7 / (bottom - top + 7), size.w * .8 / (right - left + 7));
  const big = `translate(${(size.w - left - right) / 2 * k}px, ${(size.h - top - bottom) / 2 * k}px) scale(${k})`;
  inkMove = canvas.animate([{ transform: 'none' }, { transform: big, offset: .4 }, { transform: big, offset: .75 }, { transform: 'none' }],
    { duration: 2000, delay: 200, easing: 'ease-in-out' });
}

// ------------------------------------------------------------------ game flow

/** Start a new game, or go on with a saved one (iOS drops pages in the background). */
function start(saved) {
  sequence = saved?.sequence ?? makeSequence(settings.digits, state.recent, ROUNDS);
  round = saved?.round ?? 0;
  score = saved?.score ?? 0;
  $('score').textContent = score;
  if (round >= sequence.length) {
    finish({ quiet: true });   // no tap yet, so no sound either
    return;
  }
  $('finish').classList.add('hidden');
  $('play').classList.remove('hidden');
  newRound();
}

/** Remember where the game stands. A round without points yet is played again. */
function saveGame() {
  state.game = { sequence, round: roundPoints ? round + 1 : round, score, time: Date.now() };
  store.save(storage, state);
}

/** New level or digits: finished rounds and their points stay. */
function applySettings() {
  if (!$('finish').classList.contains('hidden')) {
    start();
    return;
  }
  if (roundPoints) round++;
  if (round >= sequence.length) {
    finish();
    return;
  }
  sequence = [...sequence.slice(0, round), ...makeSequence(settings.digits, state.recent, sequence.length - round)];
  newRound();
}

function newRound() {
  attempts = 0;
  helpUsed = false;
  locked = false;
  passable = false;
  roundPoints = 0;
  clearTimeout(nextTimer);
  window.speechSynthesis?.cancel();
  clear();
  hideGuide();
  $('guideBtn').disabled = false;
  $('clearBtn').disabled = false;
  $('checkBtn').classList.remove('hidden');
  $('nextBtn').classList.add('hidden');
  $('round').textContent = `${round + 1} / ${sequence.length}`;
  $('round').setAttribute('aria-label', `Runde ${round + 1} von ${sequence.length}`);
  setProgress(round);
  fillPond(sequence[round]);
  resetMessage();
  if (settings.level === 'trace') showGuide(sequence[round]);
  requestAnimationFrame(resize);
  saveGame();
}

function outcomeOf(result, digit) {
  if (result.kind === 'digit' && result.digit === digit) return result.proper ? 'proper' : 'shape';
  if (result.kind === 'mirror') return 'mirror';
  return result.kind === 'digit' ? 'wrong' : 'unclear';
}

/** Show →. It wakes up a moment later, so that a double tap on ✓ does not skip the praise. */
function offerNext(label = 'Weiter') {
  const button = $('nextBtn');
  button.setAttribute('aria-label', label);
  button.classList.remove('hidden');
  // not `disabled`, which would take the keyboard focus away
  button.setAttribute('aria-disabled', 'true');
  clearTimeout(nextTimer);
  nextTimer = setTimeout(() => button.removeAttribute('aria-disabled'), NEXT_DELAY);
}

/** The round is done: freeze the pad and offer the next round. */
function lockRound() {
  locked = true;
  $('guideBtn').disabled = true;
  $('clearBtn').disabled = true;
  $('checkBtn').classList.add('hidden');
  offerNext();
}

function check() {
  dropResting();
  if (locked || active !== null || stale) return;
  if (!strokes.length) {
    message(TASK);
    return;
  }
  const digit = sequence[round];
  const result = recognize(strokes, digit);

  if (result.kind === 'small') {
    stale = true;
    draw();
    moveInk('small');
    message('Schreibe größer!', 'hint');
    return;
  }

  const outcome = outcomeOf(result, digit);
  store.recordAttempt(state, digit, outcome);
  store.addSample(samples, {
    expected: digit,
    outcome,
    pad: [Math.round(size.w), Math.round(size.h)],
    strokes: strokes.map(s => s.map(p => p.map(v => Math.round(v * 10) / 10))),
  });
  pickedAttempt = null;
  store.saveSamples(storage, samples);
  if ($('parents').open) renderParents();
  const fish = `${digit} ${digit === 1 ? 'Fisch' : 'Fische'}`;

  if (outcome === 'proper' || outcome === 'shape') {
    let points = outcome === 'proper' ? (helpUsed ? POINTS.properWithHelp : POINTS.proper) : POINTS.shapeOnly;
    if (attempts >= CAP_AFTER_ATTEMPTS) points = Math.min(points, POINTS.shapeOnly);
    const gained = Math.max(0, points - roundPoints);
    const firstSuccess = roundPoints === 0;
    roundPoints += gained;
    score += gained;
    $('score').textContent = score;
    if (gained) animate($('scoreBox'), 'pulse');
    setProgress(round + 1);

    if (outcome === 'proper') {
      lockRound();
      animate($('pond'), 'happy');
      sound('great');
      message(gained ? `Super! +${gained}` : 'Super!', 'good', `Super! ${fish}!`);
    } else if (attempts >= CAP_AFTER_ATTEMPTS) {
      // no more points to win in this round
      lockRound();
      stale = true;
      draw();
      showGuide(digit);
      sound('good');
      message(gained ? `Richtig! +${gained}` : 'Richtig!', 'good', `Richtig! ${fish}!`);
    } else {
      // right digit, other stroke order: show how it goes and invite another try
      stale = true;
      draw();
      passable = true;
      if (settings.level !== 'trace') helpUsed = true;
      showGuide(digit);
      offerNext();
      if (firstSuccess) {
        animate($('pond'), 'happy');
        sound('good');
        message(`Richtig! +${gained} – Jetzt wie der Stift!`, 'hint', 'Richtig! Schreib sie jetzt wie der Stift.');
      } else {
        message('Schau auf die Pfeile.', 'hint');
      }
    }
    saveGame();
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
    if (settings.level !== 'trace') helpUsed = true;
  }
  if (attempts >= SKIP_AFTER_ATTEMPTS && !passable) {
    passable = true;
    offerNext('Überspringen');
  }
  if (outcome === 'wrong') countAlong();
  if (outcome === 'mirror') moveInk('mirror');
  message({
    mirror: 'Spiegelverkehrt! Schau auf die Pfeile.',
    wrong: 'Zähle noch einmal!',
    unclear: 'Noch einmal – groß und langsam.',
  }[outcome], 'hint');
  store.save(storage, state);
}

function next() {
  dropResting();
  if ((!locked && !passable) || $('nextBtn').hasAttribute('aria-disabled')) return;
  if (!locked && strokes.length && !stale) {
    // a new attempt that was not judged yet: → must not throw it away
    check();
    return;
  }
  if (++round >= sequence.length) {
    finish();
    return;
  }
  newRound();
}

function finish({ quiet = false } = {}) {
  const max = sequence.length * POINTS.proper;
  const stars = score >= .9 * max ? 3 : score >= .65 * max ? 2 : 1;
  const isBest = store.recordGame(state, score);
  state.game = null;
  // one fish per star for the album
  const caught = store.catchFish(state, fishData.map(f => f.name), stars);
  store.save(storage, state);
  hideGuide();
  window.speechSynthesis?.cancel();
  $('play').classList.add('hidden');
  $('pond').innerHTML = '';   // its gradients share their ids with the album fish
  $('finish').classList.remove('hidden');
  $('round').textContent = `${sequence.length} / ${sequence.length}`;
  setProgress(sequence.length);
  $('finalScore').textContent = '⭐'.repeat(stars);
  $('finalScore').setAttribute('aria-label', `${stars} von 3 Sternen`);
  $('finalText').textContent = `${score} / ${max}${score === max || (isBest && state.games > 1) ? ' 🏆' : ''}`;
  $('album').innerHTML = fishData.map(f => {
    const count = state.album[f.name] ?? 0;
    const cls = caught.includes(f.name) ? 'new' : count ? '' : 'missing';
    return `<div class="${cls}" title="${count ? f.name : 'Noch nicht gefangen'}">${fishSVG(f, false)}${count > 1 ? `<b>${count}</b>` : ''}</div>`;
  }).join('');
  if (!quiet) sound('fanfare');
  renderParents();
}

// --------------------------------------------------------------- parents' area

const OUTCOME_TEXT = {
  proper: 'als richtig gewertet',
  shape: 'als richtig gewertet, andere Schreibfolge',
  mirror: 'als gespiegelt gewertet',
  wrong: 'als andere Zahl gewertet',
  unclear: 'nicht erkannt',
};

/** Small picture of a handwriting sample. */
function thumbnail(sample) {
  const [w, h] = sample.pad;
  const d = sample.strokes.map(s => 'M' + s.map(p => p.join(' ')).join(' L')).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" style="stroke-width:${Math.round(w / 22)}"/></svg>`;
}

const shownSample = () => (samples.includes(pickedAttempt) ? pickedAttempt : samples.at(-1));

function renderParents() {
  $('digitChoice').innerHTML = Array.from({ length: 10 }, (_, d) =>
    `<label><input type="checkbox" name="digit" value="${d}"${settings.digits.includes(d) ? ' checked' : ''}>${d}</label>`).join('');
  for (const input of document.querySelectorAll('input[name=level]')) input.checked = input.value === settings.level;
  $('optSound').checked = settings.sound;
  $('optSpeech').checked = settings.speech;

  const shown = [...new Set([...settings.digits, ...Object.keys(state.digits).map(Number)])].sort();
  $('statsBody').innerHTML = shown.map(d => {
    const row = state.digits[d] ?? {};
    return `<tr><th scope="row">${d}</th>${store.OUTCOMES.map(o => `<td>${row[o] ?? 0}</td>`).join('')}</tr>`;
  }).join('');
  const lately = shown.filter(d => Array.isArray(state.recent[d]) && state.recent[d].length)
    .map(d => `${d}: zuletzt ${state.recent[d].filter(o => o === 'proper').length} von ${state.recent[d].length} richtig`);
  $('statsSummary').textContent = [...lately, `Spiele: ${state.games}`, `Bestwert: ${state.best}`].join(' · ');

  const last = shownSample();
  const first = Math.max(0, samples.length - SHOWN_SAMPLES);
  $('lastSample').innerHTML = last
    ? samples.slice(first).map((sample, i) => `<button data-sample="${first + i}" aria-pressed="${sample === last}" aria-label="Versuch ${first + i + 1}">${thumbnail(sample)}</button>`).join('')
      + `<span>${last === samples.at(-1) ? 'Letzter' : 'Früherer'} Versuch: ${last.expected} gefragt, ${OUTCOME_TEXT[last.outcome]}.</span>`
    : '<span>Noch kein Versuch.</span>';
  $('disputeBtn').disabled = !last;
  $('disputeBtn').setAttribute('aria-pressed', String(!!last?.disputed));
  $('disputeBtn').textContent = last?.disputed ? 'Als falsch bewertet markiert ✓' : 'Das war falsch bewertet';
  $('sampleCount').textContent = samples.length;
  $('exportBtn').disabled = !samples.length;

  document.body.classList.toggle('pro', settings.level === 'pro');
}

$('digitChoice').onchange = event => {
  const chosen = [...document.querySelectorAll('input[name=digit]:checked')].map(input => Number(input.value));
  if (!chosen.length) {
    // at least one digit has to stay
    event.target.checked = true;
    return;
  }
  settings.digits = chosen;
  store.save(storage, state);
  applySettings();
};
for (const input of document.querySelectorAll('input[name=level]')) {
  input.onchange = () => {
    settings.level = input.value;
    store.save(storage, state);
    renderParents();
    applySettings();
  };
}
$('optSound').onchange = e => { settings.sound = e.target.checked; store.save(storage, state); };
$('optSpeech').onchange = e => {
  settings.speech = e.target.checked;
  if (!settings.speech) window.speechSynthesis?.cancel();
  store.save(storage, state);
};
$('soundTestBtn').onclick = () => {
  playSound('great');
  say('Hallo, kleiner Detektiv!');
};
$('resetBtn').onclick = () => {
  // a question a first grader cannot answer: two taps must not delete the album
  if (prompt('Fortschritt und Fischalbum löschen? Zur Sicherheit: 7 × 8 = ?')?.trim() !== '56') return;
  store.resetProgress(state);
  store.save(storage, state);
  renderParents();
};
$('lastSample').onclick = event => {
  const index = event.target.closest('[data-sample]')?.dataset.sample;
  if (index === undefined) return;
  pickedAttempt = samples[index];
  renderParents();
  document.querySelector(`[data-sample="${index}"]`)?.focus();
};
$('disputeBtn').onclick = () => {
  const last = shownSample();
  if (!last) return;
  last.disputed = !last.disputed;
  store.saveSamples(storage, samples);
  renderParents();
};
$('exportBtn').onclick = async () => {
  const name = `schriftproben-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(store.toFixtures(samples))], name, { type: 'application/json' });
  // phones: hand the file to the share sheet (mail, messages, files); elsewhere download it
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Schriftproben' });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
};
$('parents').addEventListener('toggle', renderParents);

// --------------------------------------------------------------------- buttons

$('clearBtn').onclick = () => {
  if (locked) return;
  clear();
  sound('pop');
  if (!passable) resetMessage();
};
$('checkBtn').onclick = check;
$('nextBtn').onclick = next;
$('guideBtn').onclick = () => {
  if (locked) return;
  if (settings.level !== 'trace') helpUsed = true;
  showGuide(sequence[round]);
  message('Folge den Pfeilen.');
};
// between two games is a good moment to switch to a newer version
$('restartBtn').onclick = () => { if (updateReady) loadUpdate(); else start(); };

new ResizeObserver(resize).observe($('pad'));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { refreshInk(); draw(); });
renderParents();
start(state.game);

// Offline use and "add to home screen"
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ------------------------------------------------------------------- version

/** Offer a newer version. It is never loaded on its own: that would interrupt the child. */
async function checkVersion(current) {
  try {
    const response = await fetch('js/version.js', { cache: 'no-store' });
    const latest = response.ok && (await response.text()).match(/VERSION = '([\d.]+)'/)?.[1];
    if (!latest || latest.localeCompare(current, 'en', { numeric: true }) <= 0) return;
    updateReady = true;
    $('version').classList.add('hidden');
    $('updateBtn').classList.remove('hidden');
  } catch {
    // offline
  }
}

async function loadUpdate() {
  if (!navigator.serviceWorker?.controller) {
    // no service worker to fetch the new files: renew the browser's own copies
    const files = performance.getEntriesByType('resource').map(entry => entry.name).filter(name => /\.(js|css)$/.test(name));
    await Promise.allSettled(files.map(file => fetch(file, { cache: 'reload' })));
  }
  location.reload();
}

$('updateBtn').onclick = loadUpdate;
// loaded separately, so that the game starts even if this file is missing right after a release
import('./version.js').then(({ VERSION, RELEASED }) => {
  $('version').textContent = `Version ${VERSION} · ${RELEASED}`;
  checkVersion(VERSION);
  // an app on the home screen stays open for days
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(VERSION); });
}).catch(() => {});
