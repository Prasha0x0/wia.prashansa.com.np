// Writes licences.txt: the notices of the fonts and the library that the built page carries.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const parts = [
  ['Newsreader (font, subset)', '@fontsource-variable/newsreader'],
  ['Archivo (font, subset)', '@fontsource-variable/archivo'],
  ['three.js', 'three'],
];

export async function writeLicences(root, dist) {
  let out = '';
  for (const [name, pkg] of parts) {
    const dir = path.join(root, 'node_modules', pkg);
    const { version } = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'));
    const licence = (await readFile(path.join(dir, 'LICENSE'), 'utf8')).trim();
    if (!/copyright/i.test(licence)) throw new Error(`${pkg}: the licence file has no copyright notice`);
    out += `${name}\n${pkg} ${version}\n${'='.repeat(72)}\n\n${licence}\n\n\n`;
  }
  await writeFile(path.join(dist, 'licences.txt'), out, 'utf8');
}
