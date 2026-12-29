// Finishes dist/_headers, and stops the build when a page has inline code that the policy blocks.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'parse5';

const FRESH = '  Cache-Control: public, max-age=0, must-revalidate';

export async function* filesBelow(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const filename = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* filesBelow(filename);
    else if (entry.isFile()) yield filename;
  }
}

export function* elements(node) {
  if (node.tagName) yield node;
  for (const child of node.childNodes ?? []) yield* elements(child);
  if (node.content) yield* elements(node.content);
}

export const attribute = (node, name) => node.attrs?.find((attr) => attr.name === name)?.value;

export function inspect(source, filename) {
  // With scripting off, the parser also reads what is inside noscript.
  for (const node of elements(parse(source, { scriptingEnabled: false }))) {
    for (const { name, value } of node.attrs) {
      if (name === 'style' || /^on/i.test(name) || /^\s*javascript:/i.test(value)) {
        throw new Error(`${filename}: the policy blocks the attribute ${name} on <${node.tagName}>`);
      }
    }
    if (node.tagName === 'style') throw new Error(`${filename}: inline stylesheet`);
    if (node.tagName === 'script' && attribute(node, 'src') === undefined) throw new Error(`${filename}: inline script`);
  }
}

export async function buildHeaders(dist, template) {
  if (!template.includes("script-src 'self';") || !template.includes("style-src 'self';")) {
    throw new Error('Look at the script and style rules in public/_headers.');
  }
  const fresh = [];
  for await (const filename of filesBelow(dist)) {
    const url = `/${path.relative(dist, filename).split(path.sep).join('/')}`;
    if (url === '/_headers' || url.startsWith('/_astro/')) continue;
    if (url.endsWith('.html')) inspect(await readFile(filename, 'utf8'), url);
    fresh.push(url.replace(/\/index\.html$/, '/'));
  }
  const rules = fresh.sort().map((url) => `${url}\n${FRESH}\n`);
  await writeFile(path.join(dist, '_headers'), `${template.trim()}\n\n${rules.join('\n')}`, 'utf8');
}
