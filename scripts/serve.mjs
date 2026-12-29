// A small static server for the tests. It sends the headers of dist/_headers, so the strict policy is tested too.
//   node scripts/serve.mjs [folder] [port]
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createBrotliCompress, createGzip, constants } from 'node:zlib';

const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml',
  json: 'application/json', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', woff2: 'font/woff2',
  xml: 'application/xml', txt: 'text/plain; charset=utf-8',
};

export async function resolveRoute(root, pathname) {
  const decoded = decodeURIComponent(pathname);
  if (!decoded.startsWith('/') || /[\0\\]/.test(decoded) || decoded.split('/').includes('..') || decoded === '/_headers') return null;
  const candidate = path.join(root, decoded, decoded.endsWith('/') ? 'index.html' : '');
  try {
    const filename = await realpath(candidate.replace(/[\\/]$/, ''));
    const inside = path.relative(root, filename);
    if (inside.startsWith('..') || path.isAbsolute(inside)) return null;
    return (await stat(filename)).isFile() ? filename : null;
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null;
    throw error;
  }
}

function readRules(source) {
  const rules = [];
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) {
      const pattern = line.trim().split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
      rules.push({ pattern: new RegExp(`^${pattern}$`), fields: [] });
    } else {
      const [, name, value] = /^\s+([\w-]+):\s*(.*)$/.exec(line);
      rules.at(-1).fields.push([name, value]);
    }
  }
  return rules;
}

export async function serve(folder, port = 0) {
  const root = await realpath(folder);
  const rules = readRules(await readFile(path.join(root, '_headers'), 'utf8'));
  async function answer(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    for (const { pattern, fields } of rules) {
      if (!pattern.test(url.pathname)) continue;
      for (const [name, value] of fields) {
        // The server has no TLS, so the browser must not change the address to https.
        res.setHeader(name, name === 'Content-Security-Policy' ? value.replace(/;\s*upgrade-insecure-requests/, '') : value);
      }
    }
    const found = await resolveRoute(root, url.pathname);
    const filename = found ?? path.join(root, '404.html');
    const type = types[path.extname(filename).slice(1)] ?? 'application/octet-stream';
    const { size } = await stat(filename);
    res.statusCode = found ? 200 : 404;
    res.setHeader('Content-Type', type);
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (type === 'video/mp4') {
      res.setHeader('Accept-Ranges', 'bytes');
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : size - Number(range[2]);
        const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
        await pipeline(createReadStream(filename, { start, end }), res);
        return;
      }
    }
    if (/^text|svg|json|xml/.test(type)) {
      const accepted = req.headers['accept-encoding'] ?? '';
      const codec = accepted.includes('br') ? 'br' : accepted.includes('gzip') ? 'gzip' : null;
      if (codec) {
        res.setHeader('Content-Encoding', codec);
        res.setHeader('Vary', 'Accept-Encoding');
        await pipeline(createReadStream(filename), codec === 'br'
          ? createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }) : createGzip(), res);
        return;
      }
    }
    res.setHeader('Content-Length', size);
    await pipeline(createReadStream(filename), res);
  }
  const server = createServer((req, res) => {
    answer(req, res).catch((error) => {
      if (res.headersSent || res.destroyed) res.destroy();
      else res.writeHead(error instanceof URIError ? 400 : 500).end();
    });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections(); }),
  };
}

if (import.meta.main) {
  const { origin } = await serve(process.argv[2] ?? 'dist', Number(process.argv[3] ?? 4321));
  console.log(origin);
}
