import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return { getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = String(value); }, data };
};

test('a fresh device starts with defaults', () => {
  const state = store.load(fakeStorage());
  assert.deepEqual(state.settings, { level: 'write', sound: true, speech: true, digits: [5, 6] });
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
  for (const value of ['{not json', '[]', '{"settings":{"level":"nonsense","digits":[]},"best":"high"}', '{"settings":{"digits":[5,12]},"recent":[]}']) {
    const state = store.load(fakeStorage({ 'fisch-zahlen-detektiv-v1': value }));
    assert.equal(state.settings.level, 'write');
    assert.deepEqual(state.settings.digits, [5, 6]);
    assert.deepEqual(state.recent, {});
    assert.equal(state.best, 0);
  }
});

test('storage that throws does not break the game', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  const state = store.load(broken);
  assert.doesNotThrow(() => store.save(broken, state));
  // no storage at all: the browser blocks access to it
  assert.deepEqual(store.load(null).settings.digits, [5, 6]);
  assert.deepEqual(store.loadSamples(null), []);
  assert.doesNotThrow(() => { store.save(null, state); store.saveSamples(null, []); });
});

test('recordGame reports a new best only when the score is higher', () => {
  const state = store.load(fakeStorage());
  assert.equal(store.recordGame(state, 60), true);
  assert.equal(store.recordGame(state, 60), false);
  assert.equal(store.recordGame(state, 80), true);
  assert.equal(state.games, 3);
});

test('only the latest attempts count as recent', () => {
  const state = store.load(fakeStorage());
  for (let i = 0; i < 30; i++) store.recordAttempt(state, 6, i < 25 ? 'mirror' : 'proper');
  assert.equal(state.recent[6].length, 20);
  assert.deepEqual(state.recent[6].slice(-5), Array(5).fill('proper'));
  assert.equal(state.digits[6].mirror, 25);
});

test('catchFish fills the album with missing species first', () => {
  const state = store.load(fakeStorage());
  const species = ['Hecht', 'Zander', 'Wels', 'Karpfen'];
  const first = store.catchFish(state, species, 3, () => 0);
  assert.equal(new Set(first).size, 3);
  const second = store.catchFish(state, species, 3, () => 0);
  assert.equal(Object.keys(state.album).length, 4, 'the missing species came first');
  assert.equal(new Set(second).size, 3, 'no species twice in one catch');
  assert.equal(Object.values(state.album).reduce((a, b) => a + b, 0), 6);
});

test('samples: only the newest are kept and survive a reload', () => {
  const storage = fakeStorage();
  const samples = store.loadSamples(storage);
  for (let i = 0; i < 60; i++) store.addSample(samples, { expected: 5, outcome: 'proper', pad: [300, 250], strokes: [[[i, 0], [i, 9]]] });
  store.saveSamples(storage, samples);
  const again = store.loadSamples(storage);
  assert.equal(again.length, 50);
  assert.equal(again.at(-1).strokes[0][0][0], 59);
  assert.deepEqual(store.loadSamples(fakeStorage({ 'fisch-zahlen-detektiv-samples-v1': '{broken' })), []);
});

test('exported samples say what should happen, with disputes turned around', () => {
  const strokes = [[[0, 0], [1, 1]]];
  const fixtures = store.toFixtures([
    { expected: 5, outcome: 'proper', strokes },
    { expected: 5, outcome: 'mirror', strokes },
    { expected: 6, outcome: 'shape', strokes, disputed: true },
    { expected: 6, outcome: 'unclear', strokes, disputed: true },
  ]);
  assert.deepEqual(fixtures.map(f => f.label), [undefined, 'rejected', 'rejected', undefined]);
  assert.ok(fixtures[2].note && !fixtures[0].note);
});

test('resetProgress keeps the settings', () => {
  const state = store.load(fakeStorage());
  state.settings.sound = false;
  store.recordGame(state, 50);
  store.catchFish(state, ['Hecht'], 1);
  store.recordAttempt(state, 5, 'wrong');
  store.resetProgress(state);
  assert.equal(state.settings.sound, false);
  assert.deepEqual([state.games, state.best, state.album, state.digits, state.recent], [0, 0, {}, {}, {}]);
});

test('an unfinished game can be continued, a broken or old one is ignored', () => {
  const KEY = 'fisch-zahlen-detektiv-v1';
  const game = { sequence: [5, 6, 5], round: 1, score: 10, time: Date.now() };
  const load = saved => store.load(fakeStorage({ [KEY]: JSON.stringify({ game: saved }) })).game;
  assert.deepEqual(load(game), game);
  assert.deepEqual(load({ ...game, round: 3 }).round, 3, 'all rounds done, but the end was not shown yet');
  for (const broken of [
    undefined, 'x', { ...game, sequence: [] }, { ...game, sequence: [5, 12] }, { ...game, round: 4 }, { ...game, round: -1 },
    { ...game, round: .5 }, { ...game, score: '10' }, { ...game, time: undefined }, { ...game, time: Date.now() - 13 * 3600e3 },
  ]) assert.equal(load(broken), null, JSON.stringify(broken));
});
