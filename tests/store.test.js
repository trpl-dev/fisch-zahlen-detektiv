import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return { getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = String(value); }, data };
};

test('a fresh device starts with defaults', () => {
  const state = store.load(fakeStorage());
  assert.deepEqual(state.settings, { level: 'write', sound: true, speech: true });
  assert.equal(state.best, 0);
});

test('state survives save and load', () => {
  const storage = fakeStorage();
  const state = store.load(storage);
  state.settings.level = 'trace';
  store.recordAttempt(state, 5, 'mirror');
  store.recordAttempt(state, 5, 'mirror');
  store.recordGame(state, 70);
  store.save(storage, state);
  const again = store.load(storage);
  assert.equal(again.settings.level, 'trace');
  assert.equal(again.digits[5].mirror, 2);
  assert.deepEqual([again.games, again.best], [1, 70]);
});

test('broken or foreign data falls back to defaults', () => {
  for (const value of ['{not json', '[]', '{"settings":{"level":"nonsense"},"best":"high"}']) {
    const state = store.load(fakeStorage({ 'fisch-zahlen-detektiv-v1': value }));
    assert.equal(state.settings.level, 'write');
    assert.equal(state.best, 0);
  }
});

test('storage that throws does not break the game', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  const state = store.load(broken);
  assert.doesNotThrow(() => store.save(broken, state));
});

test('recordGame reports a new best only when the score is higher', () => {
  const state = store.load(fakeStorage());
  assert.equal(store.recordGame(state, 60), true);
  assert.equal(store.recordGame(state, 60), false);
  assert.equal(store.recordGame(state, 80), true);
  assert.equal(state.games, 3);
});

test('collect returns only species that are new in the album', () => {
  const state = store.load(fakeStorage());
  assert.deepEqual(store.collect(state, ['Hecht', 'Zander']), ['Hecht', 'Zander']);
  assert.deepEqual(store.collect(state, ['Hecht', 'Wels']), ['Wels']);
  assert.equal(state.album.Hecht, 2);
});

test('resetProgress keeps the settings', () => {
  const state = store.load(fakeStorage());
  state.settings.sound = false;
  store.recordGame(state, 50);
  store.collect(state, ['Hecht']);
  store.resetProgress(state);
  assert.equal(state.settings.sound, false);
  assert.deepEqual([state.games, state.best, state.album, state.digits], [0, 0, {}, {}]);
});
