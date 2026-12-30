// Makes src/data/projects.json and src/data/media from a folder of project cards.
//
//   node scripts/import-cards.mjs <cards-folder>
//
// <cards-folder>/<slug>/ holds card.json, poster.webp and, when there are any, loop.mp4 and loop.webp.
// Four moments of loop.webp become frames.jpg, the strip of film on the printed slides.
// The order comes from src/data/order.json. A slug without a card is left out. A project with a dead link is left out.
// A wrong or incomplete card stops the import, and nothing is written.
//
// Options: --order <file>  --out <folder>  --samples (marks the deck as a test)  --no-network (does not check the links)
//          --strict (a dead link is an error too)
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readCard, readMedia } from './lib/cards.mjs';
import { filmStrip } from './lib/strip.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

async function optional(file) {
  try { return await readFile(file); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Asks for a page up to three times. Returns null when it answers, or the reason why not. */
export async function deadReason(url, { request = fetch, wait = 1500 } = {}) {
  let reason = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, wait * attempt));
    try {
      const answer = await request(url, {
        redirect: 'follow', signal: AbortSignal.timeout(20_000),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; link-check)', accept: 'text/html,*/*' },
      });
      await answer.body?.cancel();
      if (answer.ok) return null;
      reason = `status ${answer.status}`;
      if (answer.status === 404 || answer.status === 410) return reason;
    } catch (error) {
      reason = error.cause?.code ?? error.name ?? 'no answer';
    }
  }
  return reason;
}

export async function importCards({ cards, order, out, samples = false, network = true, strict = false, request, wait, log = console.log }) {
  const slugs = JSON.parse(await readFile(order, 'utf8'));
  if (!Array.isArray(slugs) || !slugs.every((slug) => typeof slug === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(slug))) {
    throw new Error(`${order} must be one list of slugs`);
  }
  if (new Set(slugs).size !== slugs.length) throw new Error(`${order} names a slug twice`);
  const reserved = slugs.filter((slug) => ['start', 'end', 'sheet', 'main', 'deck'].includes(slug));
  if (reserved.length) throw new Error(`${reserved.join(', ')} is an address of the page itself`);

  const entries = await readdir(cards, { withFileTypes: true });
  const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const faults = [], notes = [], waiting = [], ready = [];

  for (const name of folders) {
    if (!slugs.includes(name)) faults.push(`${name}: this folder is not in ${path.basename(order)}. Fix the name or add it.`);
  }
  for (const slug of slugs) {
    const dir = path.join(cards, slug);
    const source = folders.includes(slug) ? await optional(path.join(dir, 'card.json')) : null;
    if (!source) { waiting.push(slug); continue; }
    let raw;
    try { raw = JSON.parse(source.toString('utf8').replace(/^\uFEFF/, '')); } catch (error) {
      faults.push(`${slug}: card.json does not parse (${error.message})`);
      continue;
    }
    const checked = readCard(slug, raw);
    const poster = await optional(path.join(dir, 'poster.webp'));
    const loop = await optional(path.join(dir, 'loop.mp4'));
    const moving = await optional(path.join(dir, 'loop.webp'));
    const media = readMedia(slug, { poster, loop });
    faults.push(...checked.faults, ...media.faults);
    notes.push(...media.notes);
    if (checked.card && !media.faults.length) ready.push({ card: checked.card, poster, loop, moving });
  }
  if (faults.length) throw new Error(`The import stopped. Nothing was written.\n  ${faults.join('\n  ')}`);

  const dead = new Map();
  if (network) {
    // Without a network every link looks dead. Then the import must stop, not publish an empty deck.
    const offline = await deadReason('https://github.com/', { request, wait });
    if (offline) throw new Error(`The import stopped. github.com does not answer (${offline}), so the links cannot be checked.`);
    await Promise.all(ready.map(async ({ card }) => {
      for (const [name, url] of Object.entries(card.links)) {
        const reason = await deadReason(url, { request, wait });
        if (reason) dead.set(card.slug, [...(dead.get(card.slug) ?? []), `${name} ${url} (${reason})`]);
      }
    }));
  } else notes.push('The links were not checked.');
  if (strict && dead.size) throw new Error(`Dead links:\n  ${[...dead].map(([slug, list]) => `${slug}: ${list.join(', ')}`).join('\n  ')}`);

  const live = ready.filter(({ card }) => !dead.has(card.slug));
  const media = path.join(out, 'media');
  const next = `${media}.next`;
  await rm(next, { recursive: true, force: true });
  await mkdir(next, { recursive: true });
  for (const { card, poster, loop, moving } of live) {
    await mkdir(path.join(next, card.slug));
    await writeFile(path.join(next, card.slug, 'poster.webp'), poster);
    if (loop) await writeFile(path.join(next, card.slug, 'loop.mp4'), loop);
    const strip = moving && await filmStrip(moving);
    if (strip) await writeFile(path.join(next, card.slug, 'frames.jpg'), strip);
  }
  await rm(media, { recursive: true, force: true });
  await rename(next, media);
  const deck = { sample: samples, projects: live.map(({ card }) => card) };
  await writeFile(path.join(out, 'projects.json'), `${JSON.stringify(deck, null, 2)}\n`, 'utf8');

  log(`On the table (${live.length}): ${live.map(({ card }) => card.slug).join(', ') || 'nothing'}`);
  if (waiting.length) log(`No card yet (${waiting.length}): ${waiting.join(', ')}`);
  for (const [slug, list] of dead) log(`LEFT OUT, dead link. ${slug}: ${list.join(', ')}`);
  for (const note of notes) log(`Note. ${note}`);
  return { live: live.map(({ card }) => card.slug), waiting, dead: [...dead.keys()], notes };
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    order: { type: 'string' }, out: { type: 'string' }, samples: { type: 'boolean' },
    'no-network': { type: 'boolean' }, strict: { type: 'boolean' },
  } });
  if (positionals.length !== 1) {
    console.error('Use: node scripts/import-cards.mjs <cards-folder>');
    process.exit(2);
  }
  const published = path.join(root, 'src', 'data');
  const out = path.resolve(values.out ?? published);
  if (values.samples && out === published) {
    console.error('Samples never go into src/data. Give another folder with --out.');
    process.exit(2);
  }
  try {
    await mkdir(out, { recursive: true });
    await importCards({
      cards: path.resolve(positionals[0]), order: path.resolve(values.order ?? path.join(published, 'order.json')),
      out, samples: values.samples, network: !values['no-network'], strict: values.strict,
    });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
