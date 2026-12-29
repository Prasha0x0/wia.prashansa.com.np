// The rules for one project card. A wrong card stops the import with a list of all faults.
import { mp4Info, webpSize } from './media.mjs';

export const LINKS = ['site', 'repo', 'lab', 'paper', 'talk', 'colab'];
const RATIO = 1.6;

const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
const filled = (value) => typeof value === 'string' && value.trim() !== '';

/** Things that must never be on the public page. */
const FORBIDDEN = [
  [/\u2014/, 'an em dash'],
  [/women in a(i|nimation)/i, 'WIA spelled out (say "WIA Nepal")'],
  [/[a-z]:\\|\/home\/|\/mnt\/|\/Users\//i, 'a local path'],
  [/\bTODO\b|lorem ipsum/i, 'a placeholder'],
  [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, 'an email address'],
];

export function textFaults(text) {
  return FORBIDDEN.filter(([pattern]) => pattern.test(text)).map(([, name]) => name);
}

/**
 * Checks one card and returns the part of it that is published.
 * The scores of the critic stay in the card folder. They are for ranking only.
 */
export function readCard(slug, raw) {
  const faults = [];
  const fault = (text) => faults.push(`${slug}: ${text}`);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { faults: [`${slug}: card.json is not an object`], card: null };

  if (raw.slug !== slug) fault(`"slug" is ${JSON.stringify(raw.slug)}, but the folder is "${slug}"`);
  for (const name of ['title', 'tagline', 'summary', 'alt', 'limits']) {
    if (!filled(raw[name])) fault(`"${name}" is missing or empty`);
    else for (const problem of textFaults(raw[name])) fault(`"${name}" has ${problem}`);
  }
  if (filled(raw.tagline) && raw.tagline.trim().length > 90) fault(`"tagline" has ${raw.tagline.trim().length} characters, the limit is 90`);
  if (filled(raw.summary) && words(raw.summary) > 60) fault(`"summary" has ${words(raw.summary)} words, the limit is 60`);

  if (!Array.isArray(raw.facts) || raw.facts.length !== 3) fault('"facts" must have exactly 3 items');
  else raw.facts.forEach((fact, i) => {
    for (const name of ['label', 'value', 'source']) {
      // A number in the JSON is fine for a value. It is shown as text.
      const value = typeof fact?.[name] === 'number' ? String(fact[name]) : fact?.[name];
      if (!filled(value)) fault(`fact ${i + 1} has no "${name}"`);
      else for (const problem of textFaults(value)) fault(`fact ${i + 1}, "${name}" has ${problem}`);
    }
  });

  if (!Array.isArray(raw.stack) || !raw.stack.length || !raw.stack.every(filled)) fault('"stack" must be a list of names');

  const links = {};
  if (!raw.links || typeof raw.links !== 'object' || Array.isArray(raw.links)) fault('"links" is missing');
  else {
    for (const [name, url] of Object.entries(raw.links)) {
      if (url === null || url === '') continue;
      if (!LINKS.includes(name)) { fault(`the link "${name}" is not one of ${LINKS.join(', ')}`); continue; }
      let parsed = null;
      try { parsed = new URL(url); } catch { /* A fault below. */ }
      if (parsed?.protocol !== 'https:') fault(`the link "${name}" is not a full https address`);
      else links[name] = parsed.href;
    }
    if (!links.site && !links.repo) fault('"links" needs at least a site or a repo');
  }

  if (faults.length) return { faults, card: null };
  return {
    faults,
    card: {
      slug,
      title: raw.title.trim(),
      tagline: raw.tagline.trim(),
      summary: raw.summary.trim(),
      facts: raw.facts.map((fact) => ({
        label: String(fact.label).trim(), value: String(fact.value).trim(), source: String(fact.source).trim(),
      })),
      stack: raw.stack.map((name) => name.trim()),
      // One fixed order for the buttons.
      links: Object.fromEntries(LINKS.filter((name) => links[name]).map((name) => [name, links[name]])),
      alt: raw.alt.trim(),
      limits: raw.limits.trim(),
    },
  };
}

const wrongShape = ({ width, height }) => Math.abs(width / height - RATIO) > 0.02;

/** @param {{ poster: Buffer | null, loop: Buffer | null }} files */
export function readMedia(slug, { poster, loop }) {
  const faults = [], notes = [];
  if (!poster) faults.push(`${slug}: poster.webp is missing`);
  else {
    const size = webpSize(poster);
    if (!size) faults.push(`${slug}: poster.webp is not a WebP picture`);
    else if (size.width < 1200 || wrongShape(size)) faults.push(`${slug}: poster.webp is ${size.width} x ${size.height}, it must be 1600 x 1000`);
    if (poster.length > 300 * 1024) notes.push(`${slug}: poster.webp has ${Math.round(poster.length / 1024)} KB, the target is 300 KB`);
  }
  if (!loop) notes.push(`${slug}: no loop.mp4, the page shows the poster`);
  else {
    const info = mp4Info(loop);
    if (!info || !info.width) faults.push(`${slug}: loop.mp4 is not an MP4 film`);
    else {
      if (!info.h264) faults.push(`${slug}: loop.mp4 is not H.264`);
      if (wrongShape(info)) faults.push(`${slug}: loop.mp4 is ${info.width} x ${info.height}, it must be 960 x 600`);
      if (info.sound) notes.push(`${slug}: loop.mp4 has a sound track. The page keeps it muted.`);
    }
    if (loop.length > 4 * 1024 * 1024) faults.push(`${slug}: loop.mp4 has ${(loop.length / 1048576).toFixed(1)} MB, the limit is 2 MB`);
    else if (loop.length > 2 * 1024 * 1024) notes.push(`${slug}: loop.mp4 has ${(loop.length / 1048576).toFixed(1)} MB, the target is 2 MB`);
  }
  return { faults, notes };
}
