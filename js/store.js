// Settings and progress, kept in localStorage on this device only.
// The storage object is passed in, so this module also runs under Node (tests).

const KEY = 'fisch-zahlen-detektiv-v1';

export const LEVELS = ['trace', 'write', 'pro'];
export const OUTCOMES = ['proper', 'shape', 'mirror', 'wrong', 'unclear'];

const defaults = () => ({
  settings: { level: 'write', sound: true, speech: true },
  games: 0,
  best: 0,
  digits: {},   // digit -> { proper, shape, mirror, wrong, unclear }
  album: {},    // species name -> times caught
});

export function load(storage) {
  const state = defaults();
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '{}');
    Object.assign(state.settings, saved.settings);
    if (!LEVELS.includes(state.settings.level)) state.settings.level = 'write';
    for (const key of ['games', 'best']) if (Number.isFinite(saved[key])) state[key] = saved[key];
    for (const key of ['digits', 'album']) if (saved[key] && typeof saved[key] === 'object') state[key] = saved[key];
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
}

/** Returns true when the score is a new best. */
export function recordGame(state, score) {
  state.games++;
  const isBest = score > state.best;
  if (isBest) state.best = score;
  return isBest;
}

/** Add species to the album; returns the ones that are new. */
export function collect(state, species) {
  const fresh = species.filter(name => !state.album[name]);
  for (const name of species) state.album[name] = (state.album[name] ?? 0) + 1;
  return fresh;
}

export function resetProgress(state) {
  const { settings } = state;
  Object.assign(state, defaults(), { settings });
}
