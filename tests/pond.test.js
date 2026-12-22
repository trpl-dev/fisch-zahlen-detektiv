import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, fishHeight, LAYOUTS } from '../js/pond.js';

// Small deterministic random generator
const seeded = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

for (const kind of Object.keys(LAYOUTS)) {
  test(`${kind}: right number of fish, inside the pond, not overlapping`, () => {
    for (let n = 0; n <= 9; n++) {
      for (let seed = 1; seed <= 20; seed++) {
        const layout = arrange(n, seeded(seed), kind);
        assert.equal(layout.positions.length, n);
        const w = layout.width;
        const h = fishHeight(w);
        layout.positions.forEach((p, i) => {
          assert.ok(p.x - w / 2 >= -.001 && p.x + w / 2 <= 1.001, `${kind} n=${n}: fish ${i} sticks out sideways`);
          assert.ok(p.y - h / 2 >= -.001 && p.y + h / 2 <= 1.001, `${kind} n=${n}: fish ${i} sticks out vertically`);
          for (const q of layout.positions.slice(i + 1)) {
            assert.ok(Math.abs(p.x - q.x) >= w - .001 || Math.abs(p.y - q.y) >= h - .001, `${kind} n=${n}: fish overlap`);
          }
        });
      }
    }
  });
}

test('scattered fish come from left to right, the order for counting them out', () => {
  const xs = arrange(6, seeded(5), 'scatter').positions.map(p => p.x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
});

test('without a kind, different layouts come up', () => {
  const random = seeded(3);
  const kinds = new Set(Array.from({ length: 40 }, () => arrange(6, random).kind));
  assert.ok(kinds.size >= 3);
});
