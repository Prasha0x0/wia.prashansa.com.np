// Builds the site: fonts, icon, pages, licences, headers.
//   node scripts/build.mjs             the published deck, into dist
//   node scripts/build.mjs --samples   the test deck, into dist-samples
import { spawnSync } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { buildHeaders } from './build-headers.mjs';
import { writeLicences } from './licences.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const samples = process.argv.includes('--samples');
const dist = path.join(root, samples ? 'dist-samples' : 'dist');

function run(file, args = [], env = {}) {
  const { status, error } = spawnSync(process.execPath, [file, ...args], {
    cwd: root, stdio: 'inherit', env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', ...env },
  });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

const deck = JSON.parse(await readFile(path.join(root, samples ? 'tests/fixtures/deck' : 'src/data', 'projects.json'), 'utf8'));
if (deck.sample !== samples) throw new Error('The samples and the published deck are mixed up.');
if (!samples && !deck.projects.length) console.warn('Warning: the deck has no project yet. Run the import first.');

run('scripts/subset-fonts.mjs');
await sharp(path.join(root, 'public/favicon.svg'), { density: 400 }).resize(180, 180).flatten({ background: '#191b1f' }).png()
  .toFile(path.join(root, 'public/apple-touch-icon.png'));
await access(path.join(root, 'public/og.jpg')).catch(() => console.warn('Warning: public/og.jpg is missing. Run npm run og after this build, then build again.'));

run('node_modules/astro/bin/astro.mjs', ['build'], { DECK: samples ? 'samples' : 'published' });
await writeLicences(root, dist);
await buildHeaders(dist, await readFile(path.join(root, 'public/_headers'), 'utf8'));
console.log(`Built ${deck.projects.length} projects into ${path.basename(dist)}`);
