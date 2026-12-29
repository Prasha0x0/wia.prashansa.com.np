// The last check before a release. It reads the built pages and stops for a missing file or anchor, for sample cards,
// for an empty deck, and for text that must not be public.
//   node scripts/check-links.mjs [--samples] [--external-list]
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { attribute, elements, filesBelow } from './build-headers.mjs';
import { textFaults } from './lib/cards.mjs';
import { resolveRoute } from './serve.mjs';

const samples = process.argv.includes('--samples');
const base = fileURLToPath(new URL('../', import.meta.url));
const root = await realpath(path.join(base, samples ? 'dist-samples' : 'dist'));
const site = new URL('https://wia.prashansa.com.np');
const problems = new Set(), external = new Set();
let references = 0;

const text = (node) => node.nodeName === '#text' ? node.value : ['script', 'style'].includes(node.tagName) ? '' : (node.childNodes ?? []).map(text).join(' ');

for await (const filename of filesBelow(root)) {
  if (!filename.endsWith('.html')) continue;
  const name = path.relative(root, filename);
  const document = parse(await readFile(filename, 'utf8'), { scriptingEnabled: false });
  const nodes = [...elements(document)];
  const ids = nodes.map((node) => attribute(node, 'id')).filter(Boolean);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) problems.add(`${name}: the id ${id} is there twice`);
  // The contact address of the last slide is meant to be there.
  for (const fault of textFaults(text(document).replaceAll('prashansatuladhar@gmail.com', ''))) problems.add(`${name}: the text has ${fault}`);
  if (!samples && nodes.some((node) => attribute(node, 'data-sample') !== undefined)) problems.add(`${name}: sample cards in the published site`);
  for (const node of nodes) for (const { name: key, value } of node.attrs) {
    if (!['href', 'src', 'srcset', 'poster', 'data-small', 'data-large', 'data-loop'].includes(key)) continue;
    const list = key === 'srcset' ? value.split(',').map((part) => part.trim().split(/\s+/)[0]) : [value];
    for (const reference of list) {
      references++;
      const url = new URL(reference, new URL(`/${name.replace(/index\.html$/, '')}`, site));
      if (url.origin !== site.origin) { if (/^https?:$/.test(url.protocol)) external.add(url.href); continue; }
      if (!(await resolveRoute(root, url.pathname))) { problems.add(`${name}: ${reference} is missing`); continue; }
      if (url.hash && url.pathname === '/' && !ids.includes(url.hash.slice(1))) problems.add(`${name}: no anchor for ${reference}`);
    }
  }
}
if (!samples) {
  const { projects, sample } = JSON.parse(await readFile(path.join(base, 'src/data/projects.json'), 'utf8'));
  if (sample) problems.add('src/data/projects.json has samples');
  if (!projects.length) problems.add('The deck has no project');
  if (!(await resolveRoute(root, '/og.jpg'))) problems.add('og.jpg is missing. Run npm run og and build again.');
}
if (process.argv.includes('--external-list')) {
  await mkdir(path.join(base, 'reports'), { recursive: true });
  await writeFile(path.join(base, 'reports/external-urls.txt'), `${[...external].sort().join('\n')}\n`, 'utf8');
}
if (problems.size) {
  console.error([...problems].sort().join('\n'));
  process.exit(1);
}
console.log(`Checked ${references} references, ${external.size} of them lead to other sites.`);
