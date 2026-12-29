// These tests need parse5, so they run after npm ci.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildHeaders } from '../scripts/build-headers.mjs';
import { resolveRoute } from '../scripts/serve.mjs';

const template = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');

test('pages are always fresh, built files are kept, and inline code stops the build', async (t) => {
  const dist = await mkdtemp(path.join(tmpdir(), 'headers-'));
  t.after(() => rm(dist, { recursive: true, force: true }));
  await mkdir(path.join(dist, '_astro'));
  await writeFile(path.join(dist, '_astro/a.js'), '');
  const page = path.join(dist, 'index.html');
  await writeFile(page, '<!doctype html><script src="/init.js"></script><noscript><a href="/x">x</a></noscript>');
  await buildHeaders(dist, template);
  const headers = await readFile(path.join(dist, '_headers'), 'utf8');
  assert.match(headers, /\n\/\n {2}Cache-Control: public, max-age=0, must-revalidate/);
  assert.match(headers, /\/_astro\/\*\n {2}Cache-Control: public, max-age=31536000, immutable/);
  assert.doesNotMatch(headers, /_astro\/a\.js/);
  for (const html of ['<script>x()</script>', '<style>b{}</style>', '<b style="color:red">', '<b onclick="x()">', '<noscript><b style="">x</b></noscript>']) {
    await writeFile(page, `<!doctype html><body>${html}`);
    await assert.rejects(buildHeaders(dist, template), /inline|policy/);
  }
});

test('the policy allows nothing from other hosts and nothing inline', () => {
  assert.match(template, /default-src 'none'/);
  assert.doesNotMatch(template, /unsafe|https:|data:|\*\./);
});

test('the test server stays in its folder', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'serve-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'dist'));
  await writeFile(path.join(dir, 'secret.txt'), 'x');
  await writeFile(path.join(dir, 'dist/index.html'), 'x');
  const { realpath } = await import('node:fs/promises');
  const root = await realpath(path.join(dir, 'dist'));
  assert.ok(await resolveRoute(root, '/'));
  assert.equal(await resolveRoute(root, '/..%2fsecret.txt'), null);
  assert.equal(await resolveRoute(root, '/nothing'), null);
});
