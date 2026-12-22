// Settings, progress and handwriting samples, kept in localStorage on this device only.
// The storage object is passed in, so this module also runs under Node (tests).

const KEY = 'fisch-zahlen-detektiv-v1';
const SAMPLES_KEY = 'fisch-zahlen-detektiv-samples-v1';

export const LEVELS = ['trace', 'write', 'pro'];
export const OUTCOMES = ['proper', 'shape', 'mirror', 'wrong', 'unclear'];
export const DEFAULT_DIGITS = [5, 6];
const RESUME = 12 * 3600e3;     // ms an unfinished game can be continued
const RECENT = 20;      // attempts per digit that count for "how is it going lately"
const MAX_SAMPLES = 50;

const defaults = () => ({
  settings: { level: 'write', sound: true, speech: true, digits: [...DEFAULT_DIGITS] },
  games: 0,
  best: 0,
  digits: {},   // digit -> { proper, shape, mirror, wrong, unclear }, all time
  recent: {},   // digit -> the last outcomes, newest last
  album: {},    // species name -> times caught
  game: null,   // unfinished game: { sequence, round, score, time }
});

const isDigitList = list => Array.isArray(list) && list.length > 0
  && list.every(d => Number.isInteger(d) && d >= 0 && d <= 9);

const isGame = game => isDigitList(game?.sequence) && Number.isInteger(game.round)
  && game.round >= 0 && game.round <= game.sequence.length
  && Number.isFinite(game.score) && Math.abs(Date.now() - game.time) < RESUME;

export function load(storage) {
  const state = defaults();
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '{}');
    Object.assign(state.settings, saved.settings);
    if (!LEVELS.includes(state.settings.level)) state.settings.level = 'write';
    state.settings.digits = isDigitList(state.settings.digits)
      ? [...new Set(state.settings.digits)].sort()
      : [...DEFAULT_DIGITS];
    for (const key of ['games', 'best']) if (Number.isFinite(saved[key])) state[key] = saved[key];
    for (const key of ['digits', 'recent', 'album']) {
      if (saved[key] && typeof saved[key] === 'object' && !Array.isArray(saved[key])) state[key] = saved[key];
    }
    if (isGame(saved.game)) state.game = saved.game;
  } catch {
    // unreadable or blocked storage: start fresh
  }
  return state;
}

export function save(storage, state) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
  } catch {
    // private mode or full storage: the game still works, it just forgets
  }
}

/** Count how an attempt at a digit went (one of OUTCOMES). */
export function recordAttempt(state, digit, outcome) {
  const row = state.digits[digit] ??= {};
  row[outcome] = (row[outcome] ?? 0) + 1;
  const recent = Array.isArray(state.recent[digit]) ? state.recent[digit] : [];
  state.recent[digit] = [...recent, outcome].slice(-RECENT);
}

/** Returns true when the score is a new best. */
export function recordGame(state, score) {
  state.games++;
  const isBest = score > state.best;
  if (isBest) state.best = score;
  return isBest;
}

/**
 * Catch `count` fish for the album: species that are still missing first, then any.
 * Returns the names caught, in order.
 */
export function catchFish(state, species, count, random = Math.random) {
  const caught = [];
  for (let i = 0; i < count; i++) {
    const missing = species.filter(name => !state.album[name]);
    const pool = missing.length ? missing : species.filter(name => !caught.includes(name));
    const name = (pool.length ? pool : species)[Math.floor(random() * (pool.length || species.length))];
    state.album[name] = (state.album[name] ?? 0) + 1;
    caught.push(name);
  }
  return caught;
}

export function resetProgress(state) {
  const { settings } = state;
  Object.assign(state, defaults(), { settings });
}

// ------------------------------------------------------- handwriting samples

/** The last attempts, oldest first: { expected, outcome, pad, strokes, disputed? }. */
export function loadSamples(storage) {
  try {
    const saved = JSON.parse(storage.getItem(SAMPLES_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(s => s && Array.isArray(s.strokes)) : [];
  } catch {
    return [];
  }
}

export function saveSamples(storage, samples) {
  try {
    storage.setItem(SAMPLES_KEY, JSON.stringify(samples));
  } catch {
    // no room: samples are a bonus
  }
}

/** Remember an attempt; only the newest MAX_SAMPLES are kept. */
export function addSample(samples, sample) {
  samples.push(sample);
  samples.splice(0, Math.max(0, samples.length - MAX_SAMPLES));
}

const ACCEPTED = ['proper', 'shape'];

/**
 * Samples in the format of tests/fixtures: what the game decided is taken as right,
 * unless a parent disputed it - then the opposite is expected.
 */
export function toFixtures(samples) {
  return samples.map(sample => {
    const accepted = ACCEPTED.includes(sample.outcome);
    const shouldPass = sample.disputed ? !accepted : accepted;
    return {
      expected: sample.expected,
      ...(shouldPass ? {} : { label: 'rejected' }),
      ...(sample.disputed ? { note: `judged "${sample.outcome}", disputed by a parent` } : {}),
      strokes: sample.strokes,
    };
  });
}
