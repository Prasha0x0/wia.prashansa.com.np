// Shared by the screenshots, the audit and the Open Graph picture.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

export const base = fileURLToPath(new URL('../', import.meta.url));
export const folder = (samples) => path.join(base, samples ? 'dist-samples' : 'dist');
const root = process.getuid?.() === 0 ? ['--no-sandbox'] : [];
/** WebGL without a graphics card. */
export const softwareFlags = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', ...root];

export const devices = {
  desktop: { viewport: { width: 1440, height: 900 } },
  laptop: { viewport: { width: 1280, height: 720 } },
  tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  small: { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  side: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

export async function withBrowser(samples, work) {
  const server = await serve(folder(samples));
  const browser = await chromium.launch({ args: softwareFlags });
  try { return await work(server.origin, browser); } finally { await browser.close(); await server.close(); }
}

/** Opens the page with the scene, in the mode for exact pictures. */
export async function openScene(page, origin, hash = '') {
  await page.goto(`${origin}/?gl=software&shots${hash}`);
  await page.waitForFunction(() => document.documentElement.dataset.ready, null, { timeout: 180_000 });
  const ready = await page.evaluate(() => document.documentElement.dataset.ready);
  if (ready !== 'scene') throw new Error('The scene did not start. Look at the console of the page.');
}

export const still = (page, p, opening = null) => page.evaluate(([a, b]) => window.__table.still(a, b), [p, opening]);
