import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fishData, fishSVG } from '../js/fish.js';
import { VERSION } from '../js/version.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');

test('the service worker caches every file the game needs, and only files that exist', () => {
  const listed = [...read('sw.js').match(/const FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const file of listed.filter(f => f !== './')) assert.ok(existsSync(new URL(file, root)), `${file} is missing`);
  for (const file of readdirSync(new URL('js/', root))) assert.ok(listed.includes(`js/${file}`), `js/${file} is not cached for offline use`);
});

test('the version on the page is the version of the package', () => {
  assert.equal(JSON.parse(read('package.json')).version, VERSION);
  assert.equal(JSON.parse(read('package-lock.json')).version, VERSION);
  // the page looks for a newer version by searching the file for this text
  assert.equal(read('js/version.js').match(/VERSION = '([\d.]+)'/)[1], VERSION);
});

test('manifest icons exist and paths are relative', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith('/'));
    assert.ok(existsSync(new URL(icon.src, root)), icon.src);
  }
  assert.ok(!manifest.start_url.startsWith('/'));
});

test('index.html uses only relative, local resources', () => {
  const urls = [...read('index.html').matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]);
  for (const url of urls) assert.ok(!/^(\/|https?:)/.test(url), `${url} is not relative`);
});

test('every fish species has a unique name and draws', () => {
  assert.equal(new Set(fishData.map(f => f.name)).size, fishData.length);
  for (const fish of fishData) {
    const svg = fishSVG(fish, false);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.ok(!svg.includes('NaN') && !svg.includes('undefined'), fish.name);
  }
});
