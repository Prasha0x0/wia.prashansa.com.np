// Makes 13 sample cards in tests/fixtures, marked as samples, and imports them into tests/fixtures/deck.
// They only test the layout. The published deck never uses them.
import { spawnSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { importCards } from './import-cards.mjs';

const base = fileURLToPath(new URL('../tests/fixtures/', import.meta.url));
const cards = path.join(base, 'cards');
const count = 13;
const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
if (!ffmpeg) console.warn('ffmpeg is missing, so the samples have no loops.');

const grounds = ['#12202b', '#f2e8d5', '#2b1a16', '#dfe8e4', '#1c2416', '#f6f2ea', '#0f1a2e'];
const inks = ['#ffcf7a', '#8a2f22', '#e98d5b', '#24514a', '#cfe07a', '#2b4c8c', '#9fd0ff'];

/** Different kinds of pictures: points, lines, blocks, waves. The pencil lines of the scene must work with all of them. */
function picture(i, t = 0) {
  const ink = inks[i % inks.length];
  let shapes = '';
  for (let k = 0; k < 60; k++) {
    const a = k * 2.399 + i + t * 0.25, r = 38 + k * 6.4;
    const x = 800 + Math.cos(a) * r * 1.5, y = 500 + Math.sin(a) * r;
    if (i % 4 === 0) shapes += `<circle cx="${x}" cy="${y}" r="${8 + (k % 7) * 4}" fill="${ink}" fill-opacity="${0.4 + (k % 5) * 0.12}"/>`;
    if (i % 4 === 1) shapes += `<path d="M${120 + k * 23} ${900 - Math.abs(Math.sin(k * 0.21 + i + t)) * 640}V900" stroke="${ink}" stroke-width="13"/>`;
    if (i % 4 === 2) shapes += `<rect x="${x - 60}" y="${y - 34}" width="${70 + (k % 4) * 20}" height="60" fill="none" stroke="${ink}" stroke-width="5"/>`;
    if (i % 4 === 3 && k < 18) shapes += `<path d="M0 ${90 + k * 48}C400 ${40 + k * 48 + Math.sin(k + t) * 90} 900 ${190 + k * 44} 1600 ${80 + k * 50}" fill="none" stroke="${ink}" stroke-width="${3 + k % 5}"/>`;
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="1600" height="1000" fill="${grounds[i % grounds.length]}"/>${shapes}` +
    `<rect x="60" y="60" width="430" height="92" fill="#ac3127"/><text x="84" y="126" font-family="sans-serif" font-weight="700" font-size="58" fill="#fff">SAMPLE ${String(i + 1).padStart(2, '0')}</text></svg>`);
}

await rm(cards, { recursive: true, force: true });
const slugs = [];
for (let i = 0; i < count; i++) {
  const slug = `sample-${String(i + 1).padStart(2, '0')}`, dir = path.join(cards, slug);
  slugs.push(slug);
  await mkdir(dir, { recursive: true });
  // Some cards are as long as the rules allow, and some are very short.
  const long = i % 4 === 1, short = i % 4 === 2;
  const site = `https://${slug}.example.com/`;
  await writeFile(path.join(dir, 'card.json'), JSON.stringify({
    slug,
    title: long ? `Sample ${i + 1}, a long title that needs two lines` : `Sample ${i + 1}`,
    tagline: long ? 'A sample tagline that is nearly as long as the rules allow, to test the two lines here'
      : 'A sample tagline for the layout',
    summary: short ? 'This is a short sample text.'
      : 'This is a sample text. It is not about a real project. It has the length of a normal summary, so the page shows how a card looks when it is full. The real cards replace it. ' +
        (long ? 'This part makes the text as long as the rules allow, with sixty words in all, which is a lot here.' : ''),
    facts: [
      { label: long ? 'a long label for a sample number' : 'sample number', value: long ? '12,345 of 67,890' : `${40 + i}.5 %`, source: 'README.md' },
      { label: 'sample items', value: '1,234', source: 'README.md' },
      { label: 'sample size', value: '0.7 MB', source: 'outputs/metrics.json' },
    ],
    stack: ['Python', 'three.js', 'Astro'].slice(0, 1 + i % 3),
    // Most real projects have all six links, and the address of the notebook is long.
    links: { site, repo: 'https://github.com/example/sample', ...(!short && { lab: `${site}lab/`, paper: `${site}paper/`, talk: `${site}talk/`,
      colab: 'https://colab.research.google.com/github/example/a-sample-with-a-long-name/blob/main/a_sample_notebook_with_a_long_name.ipynb' }) },
    alt: `Sample picture ${i + 1}, made of simple shapes.`,
    limits: long ? 'This card is only a sample, and this sentence is long, because some real projects need two lines to say what their numbers do not show.' : 'This card is only a sample.',
    scores: { technical: 5, visual: 5, awe: 5 },
  }, null, 2));
  await sharp(picture(i)).webp({ quality: 76 }).toFile(path.join(dir, 'poster.webp'));
  // The first three samples have a loop. This is enough to test the player.
  if (ffmpeg && i < 3) {
    const frames = path.join(dir, 'frames');
    await mkdir(frames);
    for (let f = 0; f < 48; f++) {
      await sharp(picture(i, (f / 48) * Math.PI * 2)).resize(960, 600).png().toFile(path.join(frames, `${String(f).padStart(3, '0')}.png`));
    }
    const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', path.join(frames, '%03d.png'),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', '-movflags', '+faststart', path.join(dir, 'loop.mp4')], { stdio: 'inherit' });
    if (made.status !== 0) throw new Error('ffmpeg could not make the loop');
    await rm(frames, { recursive: true });
  }
}
await writeFile(path.join(base, 'order.json'), `${JSON.stringify(slugs, null, 2)}\n`);
await mkdir(path.join(base, 'deck'), { recursive: true });
await importCards({ cards, order: path.join(base, 'order.json'), out: path.join(base, 'deck'), samples: true, network: false });
