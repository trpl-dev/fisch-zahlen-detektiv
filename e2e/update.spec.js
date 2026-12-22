// Delivery: updates arrive completely, and a bad connection never stops the game.
// Runs against its own server, which behaves like GitHub Pages (files may be cached for
// ten minutes) and can release a new version, hang or fail.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { test, expect } from '@playwright/test';
import { VERSION } from '../js/version.js';

test.use({ serviceWorkers: 'allow' });

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const NEWER = '99.10.0';

/** @type {{ release?: string, mode: 'ok' | 'slow' | 'hang' | 'error', missing?: string, url: string, close: () => void }} */
let site;

test.beforeEach(async () => {
  site = { release: undefined, mode: 'ok' };
  const server = createServer(async (request, response) => {
    if (site.mode === 'hang') return;
    if (site.mode === 'error') { response.writeHead(503).end(); return; }
    const path = new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html');
    if (site.missing === path) { response.writeHead(404).end(); return; }
    if (site.mode === 'slow') await new Promise(done => setTimeout(done, 1300));
    try {
      let body = await readFile(new URL('..' + path, import.meta.url));
      if (site.release) {
        // the new version changes two files that have to fit together
        if (path === '/js/version.js') body = String(body).replace(VERSION, site.release);
        if (path === '/js/game.js') body = `document.documentElement.dataset.game = '${site.release}';\n${body}`;
      }
      response.writeHead(200, { 'Content-Type': TYPES[extname(path)], 'Cache-Control': 'max-age=600' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(done => server.listen(0, done));
  site.url = `http://localhost:${server.address().port}/`;
  site.close = () => { server.closeAllConnections(); server.close(); };
});

test.afterEach(() => site.close());

const install = async page => {
  await page.goto(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
};
const plays = page => expect(page.locator('#pond .fish').first()).toBeVisible();

test('after a release the next start brings all new files, despite the browser cache', async ({ page }) => {
  await install(page);
  site.release = NEWER;
  await page.reload();
  await expect(page.locator('#version')).toContainText(`Version ${NEWER}`);
  await expect(page.locator('html')).toHaveAttribute('data-game', NEWER);
  await expect(page.locator('#updateBtn')).toBeHidden();
});

test('a page that stays open offers the new version', async ({ page }) => {
  await install(page);
  await expect(page.locator('#updateBtn')).toBeHidden();
  site.release = NEWER;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Neue Version laden' }).click();
  await expect(page.locator('#version')).toContainText(`Version ${NEWER}`);
  await plays(page);
});

test('over a slow connection the new version arrives with the start after next', async ({ page }) => {
  await install(page);
  site.release = NEWER;
  site.mode = 'slow';
  await page.reload();
  await expect(page.locator('#version')).toContainText(VERSION);
  await expect.poll(() => page.evaluate(async () => {
    const next = await caches.open('fisch-zahlen-detektiv-next');
    return !!await next.match('complete');
  }), { timeout: 15000 }).toBe(true);
  await page.reload();
  await expect(page.locator('#version')).toContainText(`Version ${NEWER}`);
  await expect(page.locator('html')).toHaveAttribute('data-game', NEWER);
});

test('the game starts even if the version file is missing right after a release', async ({ page }) => {
  site.missing = '/js/version.js';
  await page.goto(site.url);
  await plays(page);
});

for (const mode of ['hang', 'error']) {
  test(`the game starts from its own copy when the server does not work (${mode})`, async ({ page }) => {
    await install(page);
    site.mode = mode;
    await page.reload();
    await plays(page);
    await expect(page.locator('#version')).toContainText(VERSION);
  });
}

test('the caches of other pages on the same address stay', async ({ page }) => {
  await page.goto(site.url + 'icons/icon.svg');
  await page.evaluate(() => caches.open('other-game-v3'));
  await install(page);
  expect(await page.evaluate(() => caches.keys())).toContain('other-game-v3');
});

test.describe('without a service worker', () => {
  test.use({ serviceWorkers: 'block' });
  test('the button still brings the new version', async ({ page }) => {
    await page.goto(site.url);
    await expect(page.locator('#version')).toContainText(VERSION);
    site.release = NEWER;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.getByRole('button', { name: 'Neue Version laden' }).click();
    await expect(page.locator('#version')).toContainText(`Version ${NEWER}`);
  });
});
