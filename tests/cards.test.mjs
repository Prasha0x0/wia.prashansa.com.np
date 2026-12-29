import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { deadReason, importCards } from '../scripts/import-cards.mjs';
import { readCard } from '../scripts/lib/cards.mjs';
import { mp4Info, webpSize } from '../scripts/lib/media.mjs';

const card = (slug, more = {}) => ({
  slug, title: 'Sample', tagline: 'A sample card for the tests', summary: 'This card is only a sample.',
  facts: [1, 2, 3].map((n) => ({ label: `Fact ${n}`, value: `${n}`, source: 'README.md' })),
  stack: ['Python'], links: { site: `https://${slug}.example.com/`, repo: 'https://github.com/example/sample' },
  alt: 'A grey rectangle.', limits: 'It is only a sample.', scores: { technical: 5, visual: 5, awe: 5 }, ...more,
});

function webp(width, height) {
  const bytes = Buffer.alloc(40);
  bytes.write('RIFF', 0, 'latin1');
  bytes.writeUInt32LE(32, 4);
  bytes.write('WEBPVP8X', 8, 'latin1');
  bytes.writeUInt32LE(10, 16);
  bytes.writeUIntLE(width - 1, 24, 3);
  bytes.writeUIntLE(height - 1, 27, 3);
  return bytes;
}

function box(type, ...parts) {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}

function mp4(width, height, { codec = 'avc1', sound = false } = {}) {
  const track = Buffer.alloc(84);
  track.writeUInt32BE(width * 65536, 76);
  track.writeUInt32BE(height * 65536, 80);
  const video = box('trak', box('tkhd', track), box('mdia', Buffer.from(`hdlr....vide${codec}`, 'latin1')));
  const audio = sound ? [box('trak', box('tkhd', Buffer.alloc(84)), box('mdia', Buffer.from('hdlr....soun', 'latin1')))] : [];
  return Buffer.concat([box('ftyp', Buffer.from('isom')), box('moov', video, ...audio)]);
}

async function table(t, folders, order = Object.keys(folders)) {
  const dir = await mkdtemp(path.join(tmpdir(), 'cards-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cards = path.join(dir, 'cards'), out = path.join(dir, 'out');
  await mkdir(out, { recursive: true });
  await mkdir(cards, { recursive: true });
  for (const [slug, files] of Object.entries(folders)) {
    await mkdir(path.join(cards, slug));
    for (const [name, content] of Object.entries(files)) {
      await writeFile(path.join(cards, slug, name), Buffer.isBuffer(content) ? content : JSON.stringify(content));
    }
  }
  const orderFile = path.join(dir, 'order.json');
  await writeFile(orderFile, JSON.stringify(order));
  const run = (more = {}) => importCards({ cards, order: orderFile, out, wait: 0, log: () => {}, request: async () => new Response('ok'), ...more });
  const deck = async () => JSON.parse(await readFile(path.join(out, 'projects.json'), 'utf8'));
  return { run, deck, out };
}

const whole = (slug, more) => ({ 'card.json': card(slug, more), 'poster.webp': webp(1600, 1000), 'loop.mp4': mp4(960, 600) });

test('reads the size of the media from the bytes', () => {
  assert.deepEqual(webpSize(webp(1600, 1000)), { width: 1600, height: 1000 });
  assert.equal(webpSize(Buffer.from('not a picture, but long enough to look at')), null);
  assert.deepEqual(mp4Info(mp4(960, 600)), { width: 960, height: 600, h264: true, sound: false });
  assert.equal(mp4Info(mp4(960, 600, { sound: true })).sound, true);
  assert.equal(mp4Info(Buffer.from('nothing')), null);
});

test('the order file gives the order, and the scores stay private', async (t) => {
  const { run, deck, out } = await table(t, { b: whole('b'), a: whole('a') }, ['a', 'missing', 'b']);
  const result = await run();
  assert.deepEqual(result.live, ['a', 'b']);
  assert.deepEqual(result.waiting, ['missing']);
  const { sample, projects } = await deck();
  assert.equal(sample, false);
  assert.deepEqual(projects.map((p) => p.slug), ['a', 'b']);
  assert.equal('scores' in projects[0], false);
  assert.deepEqual((await readdir(path.join(out, 'media', 'a'))).sort(), ['loop.mp4', 'poster.webp']);
});

test('a missing field stops the import and writes nothing', async (t) => {
  for (const name of ['title', 'tagline', 'summary', 'facts', 'stack', 'links', 'alt', 'limits']) {
    const files = whole('a');
    delete files['card.json'][name];
    const { run, out } = await table(t, { a: files });
    await assert.rejects(run(), new RegExp(`"${name}"`));
    assert.deepEqual(await readdir(out), []);
  }
});

test('a missing or wrong picture stops the import, a missing loop does not', async (t) => {
  const noPoster = whole('a');
  delete noPoster['poster.webp'];
  await assert.rejects((await table(t, { a: noPoster })).run(), /poster\.webp is missing/);
  await assert.rejects((await table(t, { a: { ...whole('a'), 'poster.webp': webp(1600, 900) } })).run(), /1600 x 1000/);
  await assert.rejects((await table(t, { a: { ...whole('a'), 'loop.mp4': mp4(960, 600, { codec: 'hvc1' }) } })).run(), /H\.264/);
  const noLoop = whole('a');
  delete noLoop['loop.mp4'];
  const { run, out } = await table(t, { a: noLoop });
  assert.deepEqual((await run()).live, ['a']);
  assert.deepEqual(await readdir(path.join(out, 'media', 'a')), ['poster.webp']);
});

test('a project with a dead link does not appear', async (t) => {
  const { run, deck } = await table(t, { a: whole('a'), b: whole('b') });
  const request = async (url) => new Response('', { status: url.includes('a.example') ? 404 : 200 });
  assert.deepEqual((await run({ request })).dead, ['a']);
  assert.deepEqual((await deck()).projects.map((p) => p.slug), ['b']);
  await assert.rejects(run({ request, strict: true }), /Dead links/);
});

test('no network stops the import, so an empty deck cannot replace a full one', async (t) => {
  const { run, out } = await table(t, { a: whole('a') });
  await assert.rejects(run({ request: async () => { throw new TypeError('fetch failed'); } }), /github\.com does not answer/);
  assert.deepEqual(await readdir(out), []);
});

test('a folder with a wrong name is an error', async (t) => {
  const { run } = await table(t, { a: whole('a'), typo: whole('typo') }, ['a']);
  await assert.rejects(run(), /typo: this folder is not in/);
});

test('tries again after a short fault', async () => {
  let calls = 0;
  const request = async () => new Response('', { status: ++calls < 3 ? 503 : 200 });
  assert.equal(await deadReason('https://example.com/', { request, wait: 0 }), null);
  assert.equal(calls, 3);
});

test('the text rules', () => {
  const faults = (more) => readCard('a', card('a', more)).faults.join('\n');
  assert.equal(faults({}), '');
  assert.match(faults({ summary: 'One \u2014 two.' }), /em dash/);
  assert.match(faults({ summary: `Made at ${['Women', 'in', 'AI'].join(' ')}.` }), /WIA spelled out/);
  assert.match(faults({ limits: 'See E:\\data.' }), /local path/);
  assert.match(faults({ tagline: 'x'.repeat(91) }), /limit is 90/);
  assert.match(faults({ summary: 'word '.repeat(61) }), /limit is 60/);
  assert.match(faults({ links: { site: 'http://example.com' } }), /https/);
  assert.match(faults({ links: { site: 'https://example.com', shop: 'https://example.com' } }), /"shop"/);
  assert.match(faults({ slug: 'b' }), /folder is "a"/);
});
