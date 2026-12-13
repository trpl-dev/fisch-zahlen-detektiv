import { test, expect } from '@playwright/test';
import { taughtVariant } from '../js/templates.js';
import { realStrokes } from '../js/recognizer.js';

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
  expect(await page.locator('#album .new').count()).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Noch einmal' }).click();
  await expect(page.locator('#round')).toHaveText('1 / 10');
  await expect(page.locator('#score')).toHaveText('0');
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

test('right digit in the wrong stroke direction gives 6 points', async ({ page }) => {
  const digit = await fishInPond(page);
  await write(page, digit, { reverse: true });
  await check(page);
  await expect(page.locator('#message')).toContainText('Richtig! +6');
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

test('a tiny scribble is not counted as an attempt', async ({ page }) => {
  const box = await page.locator('#ink').boundingBox();
  await page.mouse.move(box.x + 50, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 55);
  await page.mouse.up();
  await check(page);
  await expect(page.locator('#message')).toHaveText('Schreibe größer!');
});

test('writing with a finger works (touch events)', async ({ page }) => {
  const digit = await fishInPond(page);
  const strokes = await padStrokes(page, digit);
  await page.evaluate(strokes => {
    const canvas = document.getElementById('ink');
    const fire = (type, [clientX, clientY]) => {
      const touch = new Touch({ identifier: 1, target: canvas, clientX, clientY });
      canvas.dispatchEvent(new TouchEvent(type, { changedTouches: [touch], touches: type === 'touchend' ? [] : [touch], bubbles: true, cancelable: true }));
    };
    for (const stroke of strokes) {
      fire('touchstart', stroke[0]);
      for (const point of stroke.slice(1)) fire('touchmove', point);
      fire('touchend', stroke.at(-1));
    }
  }, strokes);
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
