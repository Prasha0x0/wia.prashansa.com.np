// The GIF test reads the file with sharp, so it runs after npm ci.
import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { MOST, addSheet, emptyBook, example, isEmpty, read, removeSheet, save } from '../src/lib/flipbook.ts';
import { gif, pencilPalette } from '../src/lib/gif.ts';

test('another program reads the GIF, with each pixel right', async () => {
  const width = 97, height = 61;
  const palette = Array.from({ length: 64 }, (_, i) => [i * 4, 255 - i * 4, (i * 37) % 256]);
  // Noise fills the code table several times. Flat areas test long runs.
  let seed = 3;
  const noise = Uint8Array.from({ length: width * height }, () => (seed = (seed * 16807) % 2147483647) % 64);
  const large = Uint8Array.from({ length: 640 * 446 }, (_, i) => (i % 640 < 300 ? 5 : (i * 7919) % 64));
  const flat = new Uint8Array(width * height).fill(9);
  const small = Buffer.from(gif(width, height, palette, [noise, flat], 12));
  const info = await sharp(small, { pages: -1 }).metadata();
  assert.equal(info.pages, 2);
  assert.deepEqual(info.delay, [120, 120]);
  assert.equal(info.loop, 0);
  for (const [bytes, page, w, h, frame] of [[small, 0, width, height, noise], [small, 1, width, height, flat], [Buffer.from(gif(640, 446, palette, [large], 12)), 0, 640, 446, large]]) {
    const { data, info: raw } = await sharp(bytes, { page }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(raw.width * raw.height, w * h);
    for (let i = 0; i < frame.length; i++) {
      const want = palette[frame[i]];
      if (data[i * 3] !== want[0] || data[i * 3 + 1] !== want[1] || data[i * 3 + 2] !== want[2]) assert.fail(`pixel ${i} of page ${page}`);
    }
  }
});

test('the palette finds paper and pencils', () => {
  const { palette, index } = pencilPalette([244, 236, 216], [[42, 44, 46], [43, 98, 180], [190, 52, 38]]);
  assert.ok(palette.length <= 64);
  assert.equal(index(244, 236, 216), 0);
  assert.deepEqual(palette[index(42, 44, 46)], [42, 44, 46]);
  assert.deepEqual(palette[index(190, 52, 38)], [190, 52, 38]);
});

test('sheets: add, remove, and never more than the limit', () => {
  const book = emptyBook();
  assert.ok(isEmpty(book));
  while (addSheet(book));
  assert.equal(book.sheets.length, MOST);
  assert.equal(book.at, MOST - 1);
  for (let i = 0; i < 40; i++) removeSheet(book);
  assert.deepEqual(book, { sheets: [[]], at: 0 });
});

test('a saved book comes back, and a broken one gives an empty one', () => {
  const book = example();
  assert.deepEqual(read(save(book)), book);
  for (const text of [null, '', '{', '{"v":2}', '{"v":1,"sheets":[]}', '{"v":1,"sheets":[[[9,[1,2,3]]]]}', '{"v":1,"sheets":[[[0,[1,2]]]]}', '{"v":1,"sheets":[[[0,["x",2,3]]]]}']) {
    assert.deepEqual(read(text), emptyBook(), String(text));
  }
  assert.ok(save(book).length < 120_000);
});
