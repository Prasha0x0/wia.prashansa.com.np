import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readCard, textFaults } from '../scripts/lib/cards.mjs';
import * as copy from '../src/data/copy.ts';
import { endDrawing, startDrawing } from '../src/lib/drawing.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFile(path.join(root, file), 'utf8');

test('the words of the page follow the rules', () => {
  const all = [];
  const walk = (value) => { if (typeof value === 'string') all.push(value); else Object.values(value).forEach(walk); };
  walk({ ...copy, links: {} });
  const text = all.join('\n');
  assert.deepEqual(textFaults(text), []);
  assert.match(text, /WIA Nepal/);
  assert.match(`${copy.start.wiaBefore} ${copy.start.wiaName}`, /^In 2026 I participated in WIA Nepal$/);
  assert.match(copy.start.personal, /not an official page/);
  assert.doesNotMatch(text, /\b(fellow|fellowship|intern|internship|ambassador|endorsed|passionate|cutting-edge|revolutionary)\b/i);
  assert.equal(copy.links.wia, 'https://www.wianepal.org/');
});

test('the published deck has no samples, and each card in it is whole', async () => {
  const { sample, projects } = JSON.parse(await read('src/data/projects.json'));
  const order = JSON.parse(await read('src/data/order.json'));
  assert.equal(sample, false);
  assert.deepEqual(projects.map((p) => p.slug), order.filter((slug) => projects.some((p) => p.slug === slug)));
  for (const project of projects) {
    assert.ok(!project.slug.startsWith('sample'));
    assert.deepEqual(readCard(project.slug, project).faults, []);
    assert.equal('scores' in project, false);
  }
});

test('the drawings work for each size of the deck and have no inline style', () => {
  for (const last of [1, 2, 14, 20]) for (const svg of [startDrawing(last), endDrawing(last)]) {
    assert.match(svg, /^<svg [^>]*width="1600" height="1000"/);
    assert.doesNotMatch(svg, /NaN|undefined|style=|Infinity/);
  }
});

test('no page and no component has an inline style or an inline handler', async () => {
  for (const dir of ['src/components', 'src/layouts', 'src/pages']) for (const name of await readdir(path.join(root, dir))) {
    if (!name.endsWith('.astro')) continue;
    assert.doesNotMatch(await read(path.join(dir, name)), /\sstyle=|\son(click|load|error)=|define:vars/, name);
  }
});

test('paper colours have enough contrast', async () => {
  const css = await read('src/styles/tokens.css');
  const pair = (name) => new RegExp(`--${name}: light-dark\\((#\\w+), (#\\w+)\\)`).exec(css).slice(1);
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const ground of ['paper', 'paper-2']) for (const name of ['ink', 'body', 'muted', 'blue', 'red']) for (const i of [0, 1]) {
    const value = contrast(pair(name)[i], pair(ground)[i]);
    assert.ok(value >= 4.5, `${name} on ${ground}, ${i ? 'dark' : 'light'}: ${value.toFixed(2)}`);
  }
  for (const i of [0, 1]) for (const ground of ['button', 'button-hover']) assert.ok(contrast(pair('on-button')[i], pair(ground)[i]) >= 4.5, ground);
});
