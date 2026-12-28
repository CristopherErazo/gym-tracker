// Guards the release checklist: every app file is cached offline, and versions match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../js/version.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const files = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [relative(root, p)];
});

test('sw.js cache version matches APP_VERSION', () => {
  assert.equal(sw.match(/CACHE_VERSION = '([^']+)'/)[1], APP_VERSION);
});

test('every cached file exists', () => {
  for (const f of files) if (f !== './') assert.ok(existsSync(join(root, f)), `missing ${f}`);
});

test('every app file is in the offline cache list', () => {
  const app = [...walk(join(root, 'js')), ...walk(join(root, 'data')), ...walk(join(root, 'icons')), ...walk(join(root, 'vendor')).filter((f) => f.endsWith('.js')), 'index.html', 'styles.css', 'manifest.json'];
  for (const f of app) assert.ok(files.includes(f.split('\\').join('/')), `not cached: ${f}`);
});
