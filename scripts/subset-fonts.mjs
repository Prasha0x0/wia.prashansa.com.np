// Cuts the two web fonts to the letters and the weights that the page uses.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'src/assets/fonts');
let letters = '';
for (let c = 0x20; c < 0x7f; c++) letters += String.fromCharCode(c);
letters += '\u00a0©×·éèāīūṭḍṇśṣñ‘’“”–…•→←↑↓−±≤≥½°µ²³';

const jobs = [
  ['newsreader.woff2', '@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2', { wght: { min: 400, max: 600 } }],
  ['archivo.woff2', '@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2', { wght: { min: 400, max: 700 }, wdth: { min: 75, max: 100 } }],
];
await mkdir(out, { recursive: true });
for (const [name, from, variationAxes] of jobs) {
  const font = await subsetFont(await readFile(join(root, 'node_modules', from)), letters, { targetFormat: 'woff2', variationAxes });
  await writeFile(join(out, name), font);
  console.log(`fonts: ${name} ${(font.length / 1024).toFixed(1)} KB`);
}
