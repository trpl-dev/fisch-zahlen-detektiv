import { test, expect } from '@playwright/test';
import { taughtVariant } from '../js/templates.js';
import { realStrokes } from '../js/recognizer.js';
import { RELEASED, VERSION } from '../js/version.js';

/** Strokes of a digit as the guide teaches it, scaled into the writing pad. */
async function padStrokes(page, digit, { mirror = false, reverse = false } = {}) {
  await page.locator('#ink').scrollIntoViewIfNeeded();
  const box = await page.locator('#ink').boundingBox();
  const height = box.height * .8;
  return realStrokes(taughtVariant(digit)).map(stroke => {
    const points = stroke.map(([x, y]) => [
      box.x + box.width / 2 + (mirror ? -1 : 1) * (x - .31) * height,
      box.y + box.height * .1 + y * height,
    ]);
    return reverse ? points.reverse() : points;
  });
}

async function write(page, digit, options) {
  for (const stroke of await padStrokes(page, digit, options)) {
    await page.mouse.move(...stroke[0]);
    await page.mouse.down();
    for (const point of stroke.slice(1)) await page.mouse.move(...point, { steps: 2 });
    await page.mouse.up();
  }
}

/** Play touch events on the pad: [type, identifier, x, y, touchType?] with x and y relative to it. */
const touches = (page, events) => page.evaluate(events => {
  const canvas = document.getElementById('ink');
  const pad = document.getElementById('pad');   // the canvas itself may be moving
  const box = { left: pad.getBoundingClientRect().left + pad.clientLeft, top: pad.getBoundingClientRect().top + pad.clientTop };
  for (const [type, identifier, x, y, touchType] of events) {
    // plain events with the fields the game reads: WebKit has no Touch constructor
    const touch = { identifier, target: canvas, clientX: box.left + x, clientY: box.top + y, touchType };
    canvas.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { changedTouches: [touch] }));
  }
}, events);

/** A digit as touch events, one list per stroke. */
async function touchStrokes(page, digit, id = 1, touchType) {
  const strokes = await padStrokes(page, digit);
  const box = await page.locator('#ink').boundingBox();
  return strokes.map(stroke => {
    const at = ([x, y]) => [x - box.x, y - box.y, touchType];
    return [['touchstart', id, ...at(stroke[0])], ...stroke.slice(1).map(p => ['touchmove', id, ...at(p)]), ['touchend', id, ...at(stroke.at(-1))]];
  });
}

const fishInPond = page => page.locator('#pond .fish').count();
const check = page => page.getByRole('button', { name: 'Prüfen' }).click();
const next = page => page.getByRole('button', { name: 'Weiter' }).click();
const other = digit => (digit === 5 ? 6 : 5);

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  page.errors = errors;
  await page.goto('./');
  await expect(page.locator('#pond .fish').first()).toBeVisible();
});

test.afterEach(async ({ page }) => {
  expect(page.errors).toEqual([]);
});

test('a perfect game gives 100 points, three stars and fish for the album', async ({ page }) => {
  test.slow();
  for (let round = 1; round <= 10; round++) {
    await expect(page.locator('#round')).toHaveText(`${round} / 10`);
    const digit = await fishInPond(page);
    expect([5, 6]).toContain(digit);
    await write(page, digit);
    await check(page);
    await expect(page.locator('#message')).toHaveText('Super! +10');
    await expect(page.locator('#score')).toHaveText(String(round * 10));
    await next(page);
  }
  await expect(page.locator('#finalScore')).toHaveText('⭐⭐⭐');
  await expect(page.locator('#finalText')).toContainText('100 / 100');
  // one fish per star goes into the album
  await expect(page.locator('#album .new')).toHaveCount(3);
  // every cell stays in its column, clear of the button (Safari once made them wider)
  const [album, button] = [await page.locator('#album').boundingBox(), await page.locator('#restartBtn').boundingBox()];
  for (const cell of await page.locator('#album > div').all()) {
    const box = await cell.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(album.x + album.width + 12);
    expect(box.y + box.height).toBeLessThan(button.y);
  }
  // fish left in the hidden pond would take the colours from the album (same gradient ids)
  await expect(page.locator('#pond .fish')).toHaveCount(0);

  await page.getByRole('button', { name: 'Noch einmal' }).click();
  await expect(page.locator('#round')).toHaveText('1 / 10');
  await expect(page.locator('#score')).toHaveText('0');
});

test('no fish is cut off at the edge of its picture', async ({ page }) => {
  const cut = await page.evaluate(async () => {
    const { fishData, fishSVG } = await import('./js/fish.js');
    const place = document.body.appendChild(document.createElement('div'));
    return fishData.filter(fish => {
      place.innerHTML = fishSVG(fish, false);
      const b = place.firstChild.getBBox();
      return b.x < 0 || b.y < 0 || b.x + b.width > 155 || b.y + b.height > 82;
    }).map(fish => fish.name);
  });
  expect(cut).toEqual([]);
});

test('a mirrored digit is caught, the guide appears and the next try replaces the ink', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { mirror: true });
  await check(page);
  await expect(page.locator('#message')).toHaveText('Spiegelverkehrt! Schau auf die Pfeile.');
  await expect(page.locator('#guideDigit path').first()).toBeAttached();
  await expect(page.locator('#score')).toHaveText('0');

  // no "clear" needed: writing again starts a fresh attempt
  await write(page, digit);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +8');
});

test('right digit in the wrong stroke direction: 6 points, then a second try for the rest', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { reverse: true });
  await check(page);
  await expect(page.locator('#message')).toContainText('Richtig! +6');
  await expect(page.locator('#guideDigit path').first()).toBeAttached();
  await expect(page.locator('#score')).toHaveText('6');

  await write(page, digit);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +2');
  await expect(page.locator('#score')).toHaveText('8');
  await next(page);
  await expect(page.locator('#round')).toHaveText('2 / 10');
});

test('after the wrong stroke direction the child may also just go on', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { reverse: true });
  await check(page);
  await next(page);
  await expect(page.locator('#round')).toHaveText('2 / 10');
  await expect(page.locator('#score')).toHaveText('6');
});

test('the wrong number asks to count again; after three misses the round can be skipped', async ({ page }) => {
  const digit = await fishInPond(page);
  for (let attempt = 0; attempt < 3; attempt++) {
    await write(page, other(digit));
    await check(page);
    await expect(page.locator('#message')).toHaveText('Zähle noch einmal!');
  }
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await expect(page.locator('#round')).toHaveText('2 / 10');
  await expect(page.locator('#score')).toHaveText('0');
});

test('other shapes are not accepted', async ({ page }) => {
  for (const digit of [0, 3, 8]) {
    await write(page, digit);
    await check(page);
    await expect(page.locator('#message')).toHaveClass(/hint/);
    await expect(page.locator('#score')).toHaveText('0');
  }
});

test('a double tap on the check button does not skip the praise', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit);
  const box = await page.locator('#checkBtn').boundingBox();
  const spot = [box.x + box.width * .8, box.y + box.height / 2];
  await page.mouse.click(...spot);
  await page.mouse.click(...spot);
  await expect(page.locator('#message')).toHaveText('Super! +10');
  await expect(page.locator('#round')).toHaveText('1 / 10');
  await next(page);
  await expect(page.locator('#round')).toHaveText('2 / 10');
});

test('the arrow judges a second try instead of throwing it away', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { reverse: true });
  await check(page);
  await write(page, digit);
  await next(page);
  await expect(page.locator('#message')).toHaveText('Super! +2');
  await expect(page.locator('#round')).toHaveText('1 / 10');
  await next(page);
  await expect(page.locator('#round')).toHaveText('2 / 10');
});

test('the arrow keeps the keyboard focus when it judges a second try', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { reverse: true });
  await check(page);
  await write(page, digit);
  const arrow = page.getByRole('button', { name: 'Weiter' });
  await expect(arrow).toBeEnabled();
  await arrow.press('Enter');
  await expect(page.locator('#message')).toHaveText('Super! +2');
  await expect(arrow).toBeEnabled();
  await expect(arrow).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#round')).toHaveText('2 / 10');
});

test('after a wrong number the fish are counted out', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, other(digit));
  await check(page);
  const growing = await page.evaluate(() => document.getAnimations()
    .filter(a => a.effect.getKeyframes().some(k => k.scale === '1.35')).length);
  expect(growing).toBe(digit);
});

test('checking an empty pad repeats the task', async ({ page }) => {
  await check(page);
  await expect(page.locator('#message')).toHaveText('Schreibe die Zahl!');
});

test('tracing: a miss costs nothing', async ({ page }) => {
  await page.locator('#parents summary').click();
  await page.getByLabel(/Nachspuren/).check();
  const digit = await fishInPond(page);
  await write(page, digit, { mirror: true });
  await check(page);
  await write(page, digit);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');
});

test('the game plays without storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
  });
  await page.reload();
  await write(page, await fishInPond(page));
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');
});

test('a tiny scribble is not counted as an attempt and is replaced by the next one', async ({ page }) => {
  const box = await page.locator('#ink').boundingBox();
  await page.mouse.move(box.x + 50, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 55);
  await page.mouse.up();
  await check(page);
  await expect(page.locator('#message')).toHaveText('Schreibe größer!');
  await write(page, await fishInPond(page));
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');
});

// a resting hand: it touches the pad and only trembles
const PALM = { down: ['touchstart', 9, 300, 150], tremble: ['touchmove', 9, 303, 152], up: ['touchend', 9, 303, 152] };
const withPalm = {
  'before the finger': strokes => [PALM.down, ...strokes.flatMap(s => [s[0], PALM.tremble, ...s.slice(1)]), PALM.up],
  'before the finger, leaving first': ([first, ...rest]) => [PALM.down, first[0], PALM.up, ...first.slice(1), ...rest.flat()],
  'in the middle of a stroke': ([first, ...rest]) => [...first.slice(0, 5), PALM.down, PALM.tremble, ...first.slice(5), ...rest.flat(), PALM.up],
  'and stays while checking': strokes => [...strokes.flat(), PALM.down, PALM.tremble],
};
for (const [when, events] of Object.entries(withPalm)) {
  test(`a hand resting on the pad does not disturb: ${when}`, async ({ page }) => {
    const digit = await fishInPond(page);
    await touches(page, events(await touchStrokes(page, digit)));
    await check(page);
    await expect(page.locator('#message')).toHaveText('Super! +10');
  });
}

test('the pen of the guide makes way for a finger next to a resting hand', async ({ page }) => {
  const digit = await fishInPond(page);
  const [first] = await touchStrokes(page, digit);
  await touches(page, [PALM.down]);
  await page.getByRole('button', { name: 'Schreibhilfe' }).click();
  await expect(page.locator('#guideDigit .pen')).toBeAttached();
  await touches(page, first.slice(0, 12));
  await expect(page.locator('#guideDigit .pen')).toHaveCount(0);
});

test('a stylus writes although a hand rests on the pad', async ({ page }) => {
  const digit = await fishInPond(page);
  const strokes = await touchStrokes(page, digit, 2, 'stylus');
  await touches(page, [PALM.down, ...strokes.flat(), PALM.up]);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');
});

test('a pen that sends pointer and touch events writes each stroke once', async ({ page }) => {
  const digit = await fishInPond(page);
  const strokes = await touchStrokes(page, digit, 2, 'stylus');
  const mouse = await padStrokes(page, digit);
  for (const [i, stroke] of mouse.entries()) {
    await page.mouse.move(...stroke[0]);
    await page.mouse.down();
    await touches(page, [strokes[i][0]]);
    for (const [k, point] of stroke.slice(1).entries()) {
      await page.mouse.move(...point);
      await touches(page, [strokes[i][k + 1]]);
    }
    await page.mouse.up();
    await touches(page, [strokes[i].at(-1)]);
  }
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');
});

test('the guide shows on top of judged ink and its pen makes way for the child', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { reverse: true });
  await check(page);
  await expect(page.locator('#pad')).toHaveClass(/stale/);
  await expect(page.locator('#guideDigit .pen')).toBeAttached();
  await write(page, digit);
  await expect(page.locator('#pad')).not.toHaveClass(/stale/);
  await expect(page.locator('#guideDigit .pen')).toHaveCount(0);
  await expect(page.locator('#guideDigit path').first()).toBeAttached();
});

test('a mirrored digit turns over; writing meanwhile lands where the finger is', async ({ page }) => {
  const digit = await fishInPond(page);
  const strokes = await touchStrokes(page, digit);
  await write(page, digit, { mirror: true });
  await check(page);
  const moving = () => page.evaluate(() => document.getElementById('ink').getAnimations().length);
  expect(await moving()).toBe(1);
  await page.waitForTimeout(1300);
  await touches(page, strokes.flat());
  expect(await moving()).toBe(0);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +8');
});

test('after a mirrored digit at the side the whole pad still takes ink', async ({ page }) => {
  const digit = await fishInPond(page);
  const box = await page.locator('#pad').boundingBox();
  const line = async x => {
    await page.mouse.move(x, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(x, box.y + 90, { steps: 4 });
    await page.mouse.up();
  };
  for (const stroke of await padStrokes(page, digit, { mirror: true })) {
    await page.mouse.move(stroke[0][0] + box.width / 5, stroke[0][1]);
    await page.mouse.down();
    for (const [x, y] of stroke.slice(1)) await page.mouse.move(x + box.width / 5, y);
    await page.mouse.up();
  }
  await check(page);
  await expect(page.locator('#message')).toContainText('Spiegelverkehrt');
  await page.waitForTimeout(1300);
  // the canvas has moved; the finger lands beside it
  await line(box.x + 15);
  await expect(page.locator('#pad')).not.toHaveClass(/stale/);
  await page.getByRole('button', { name: 'Löschen' }).click();
  await write(page, digit);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +8');
});

test('a reload goes on with the same game', async ({ page }) => {
  await write(page, await fishInPond(page));
  await check(page);
  await next(page);
  await expect(page.locator('#round')).toHaveText('2 / 10');
  const digit = await fishInPond(page);
  await page.reload();
  await expect(page.locator('#round')).toHaveText('2 / 10');
  await expect(page.locator('#score')).toHaveText('10');
  expect(await fishInPond(page)).toBe(digit);
  // a round that was solved is not played again
  await write(page, digit);
  await check(page);
  await expect(page.locator('#score')).toHaveText('20');
  await page.reload();
  await expect(page.locator('#round')).toHaveText('3 / 10');
  await expect(page.locator('#score')).toHaveText('20');
});

test('another level or digit keeps the points and the finished rounds', async ({ page }) => {
  await write(page, await fishInPond(page));
  await check(page);
  await page.locator('#parents summary').click();
  await page.getByLabel(/Nachspuren/).check();
  await expect(page.locator('#round')).toHaveText('2 / 10');
  await expect(page.locator('#score')).toHaveText('10');
  await page.getByLabel('6', { exact: true }).uncheck();
  await expect(page.locator('#round')).toHaveText('2 / 10');
  expect(await fishInPond(page)).toBe(5);
});

test('deleting the progress asks a question a child cannot answer', async ({ page }) => {
  await write(page, await fishInPond(page));
  await check(page);
  await page.locator('#parents summary').click();
  await expect(page.locator('#statsSummary')).toContainText('zuletzt 1 von 1 richtig');
  const answers = ['', '56'];
  page.on('dialog', dialog => dialog.accept(answers.shift()));
  await page.getByRole('button', { name: 'Fortschritt löschen' }).click();
  await expect(page.locator('#statsSummary')).toContainText('zuletzt 1 von 1 richtig');
  await page.getByRole('button', { name: 'Fortschritt löschen' }).click();
  await expect(page.locator('#statsSummary')).not.toContainText('zuletzt');
});

test('a parent can dispute an earlier attempt', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { mirror: true });
  await check(page);
  await write(page, digit);
  await check(page);
  await page.locator('#parents summary').click();
  await expect(page.locator('#lastSample')).toContainText('Letzter Versuch');
  await page.getByRole('button', { name: 'Versuch 1' }).click();
  await expect(page.locator('#lastSample')).toContainText('Früherer Versuch');
  await expect(page.locator('#lastSample')).toContainText('als gespiegelt gewertet');
  await page.getByRole('button', { name: 'Das war falsch bewertet' }).click();
  const disputed = await page.evaluate(() => JSON.parse(localStorage.getItem('fisch-zahlen-detektiv-samples-v1')).map(s => !!s.disputed));
  expect(disputed).toEqual([true, false]);
});

for (const [width, height] of [[852, 340], [667, 331]]) {
  test(`the end screen fits a phone held sideways at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      const key = 'fisch-zahlen-detektiv-v1';
      const state = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...state, game: { ...state.game, round: 10, score: 100 } }));
    });
    await page.reload();
    await expect(page.locator('#finalText')).toHaveText('100 / 100 🏆');
    await expect(page.locator('#restartBtn')).toBeInViewport({ ratio: 1 });
  });
}

test('writing with a finger works (touch events)', async ({ page }) => {
  const digit = await fishInPond(page);
  await touches(page, (await touchStrokes(page, digit)).flat());
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');
});

test('the help button shows the guide and costs two points', async ({ page }) => {
  const digit = await fishInPond(page);
  await page.getByRole('button', { name: 'Schreibhilfe' }).click();
  await expect(page.locator('#guideDigit path').first()).toBeAttached();
  await write(page, digit);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +8');
});

test('levels: tracing always shows the guide, pro hides help', async ({ page }) => {
  await page.locator('#parents summary').click();
  await page.getByLabel(/Nachspuren/).check();
  await expect(page.locator('#guideDigit path').first()).toBeAttached();
  const digit = await fishInPond(page);
  await write(page, digit);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');

  await page.getByLabel(/Profi/).check();
  await expect(page.getByRole('button', { name: 'Schreibhilfe' })).toBeHidden();
  await expect(page.locator('#guideDigit path')).toHaveCount(0);
});

test('progress and settings survive a reload', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { mirror: true });
  await check(page);
  await page.locator('#parents summary').click();
  await page.getByLabel('Töne').uncheck();
  await page.reload();
  await page.locator('#parents summary').click();
  await expect(page.getByLabel('Töne')).not.toBeChecked();
  const row = page.locator('#statsBody tr', { has: page.locator('th', { hasText: String(digit) }) });
  await expect(row.locator('td').nth(2)).toHaveText('1'); // column "gespiegelt"
});

test('the page fits a phone screen without horizontal scrolling', async ({ page }) => {
  await page.locator('#parents summary').click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

// phones with browser bars, upright and sideways, and tablets
for (const [width, height] of [[390, 664], [375, 553], [844, 340], [768, 954], [1024, 690]]) {
  test(`pond, hint, pad and buttons are visible together at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.reload();
    const digit = await fishInPond(page);
    const before = await page.locator('#pad').boundingBox();
    await write(page, digit, { mirror: true });
    await check(page);
    for (const id of ['#pond', '#message', '#pad', '#checkBtn']) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
    expect((await page.locator('#pad').boundingBox()).y, 'the hint moves nothing').toBeCloseTo(before.y, 0);
  });
}

test('the version is on the start page, without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.reload();
  await expect(page.locator('#version')).toHaveText(`Version ${VERSION} · ${RELEASED}`);
  await expect(page.locator('#version')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#updateBtn')).toBeHidden();
});

for (const scheme of ['light', 'dark']) {
  test(`the ink stands out from the pad in the ${scheme} colour scheme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.reload();
    await write(page, 5);
    // compare a pixel on the first stroke with the empty corner of the pad
    const [start] = (await padStrokes(page, 5))[0];
    const contrast = await page.evaluate(([x, y]) => {
      const canvas = document.getElementById('ink');
      const rect = canvas.getBoundingClientRect();
      const k = canvas.width / rect.width;
      const [r, g, b, a] = canvas.getContext('2d').getImageData((x - rect.left) * k, (y - rect.top + 6) * k, 1, 1).data;
      const pad = getComputedStyle(document.getElementById('pad')).backgroundColor.match(/[\d.]+/g).map(Number);
      const luminance = ([r, g, b]) => (r * 299 + g * 587 + b * 114) / 1000;
      return a ? Math.abs(luminance([r, g, b]) - luminance(pad)) : 0;
    }, start);
    expect(contrast).toBeGreaterThan(120);
  });
}

test('parents can pick other digits', async ({ page }) => {
  await page.locator('#parents summary').click();
  await page.getByLabel('3', { exact: true }).check();
  await page.getByLabel('5', { exact: true }).uncheck();
  await page.getByLabel('6', { exact: true }).uncheck();
  expect(await fishInPond(page)).toBe(3);
  await write(page, 3);
  await check(page);
  await expect(page.locator('#message')).toHaveText('Super! +10');
  // the last digit cannot be switched off
  await page.getByLabel('3', { exact: true }).uncheck({ force: true }).catch(() => {});
  await expect(page.getByLabel('3', { exact: true })).toBeChecked();
});

test('attempts are kept as samples; a parent can dispute the last one and save them', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, other(digit));
  await check(page);
  await page.locator('#parents summary').click();
  await expect(page.locator('#sampleCount')).toHaveText('1');
  await expect(page.locator('#lastSample')).toContainText(`${digit} gefragt, als andere Zahl gewertet`);
  // the open area keeps up with the game
  await write(page, digit, { mirror: true });
  await check(page);
  await expect(page.locator('#lastSample')).toContainText(`${digit} gefragt, als gespiegelt gewertet`);
  await page.getByRole('button', { name: 'Das war falsch bewertet' }).click();
  await expect(page.locator('#disputeBtn')).toHaveAttribute('aria-pressed', 'true');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Schriftproben speichern' }).click();
  const fs = await import('node:fs');
  const saved = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
  expect(saved).toHaveLength(2);
  // disputed: the digit that was asked for should have been accepted
  expect(saved[1]).toMatchObject({ expected: digit });
  expect(saved[1].label).toBeUndefined();
  expect(saved[1].note).toContain('disputed');

  await page.reload();
  await page.locator('#parents summary').click();
  await expect(page.locator('#sampleCount')).toHaveText('2');
});
