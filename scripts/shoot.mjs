// Screenshots and contact sheets, in reports/shoot.
//   node scripts/shoot.mjs [--samples] [--only opening,slides,moves,sheet,present,plain,flat,print] [--device desktop,phone] [--theme light]
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { base, devices, openScene, still, withBrowser } from './browser.mjs';

const { values } = parseArgs({ options: {
  samples: { type: 'boolean', default: false }, all: { type: 'boolean', default: false }, only: { type: 'string' }, device: { type: 'string' }, theme: { type: 'string', default: 'light' },
} });
const parts = values.only?.split(',') ?? ['opening', 'slides', 'moves', 'sheet', 'present', 'plain', 'flat', 'print'];
const chosen = values.device?.split(',') ?? ['desktop', 'phone'];
for (const name of chosen) if (!devices[name]) throw new Error(`Unknown device ${name}. Choose from ${Object.keys(devices).join(', ')}.`);
const out = path.join(base, 'reports/shoot');
if (!values.only && !values.device) await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const night = values.theme === 'dark' ? '-dark' : '';

/** One contact sheet for each part and device. */
async function contact(name, shots, wide) {
  if (!shots.length) return;
  const width = wide ? 480 : 260, height = wide ? 300 : 563, columns = wide ? 4 : 6;
  const tiles = await Promise.all(shots.map(async ({ label, png }, i) => {
    const input = await sharp(png).resize(width, height, { fit: 'contain', position: 'top', background: '#fff' }).extend({ bottom: 24, background: '#fff' })
      .composite([{ input: Buffer.from(`<svg width="${width}" height="24"><text x="6" y="17" font-family="sans-serif" font-size="14">${label}</text></svg>`), top: height, left: 0 }]).png().toBuffer();
    return { input, left: (i % columns) * (width + 8), top: Math.floor(i / columns) * (height + 32) };
  }));
  await sharp({ create: {
    width: Math.min(columns, shots.length) * (width + 8), height: Math.ceil(shots.length / columns) * (height + 32), channels: 3, background: '#777',
  } }).composite(tiles).jpeg({ quality: 84 }).toFile(path.join(out, `contact-${name}${night}.jpg`));
}

await withBrowser(values.samples, async (origin, browser) => {
  for (const device of chosen) {
    const options = { ...devices[device], colorScheme: values.theme };
    const wide = options.viewport.width > options.viewport.height;
    const open = async (more = {}) => {
      const context = await browser.newContext({ ...options, ...more });
      const page = await context.newPage();
      page.setDefaultTimeout(120_000);
      page.on('pageerror', (error) => console.error(`${device}: ${error.message}`));
      page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) console.error(`${device}: ${message.text()}`); });
      return page;
    };
    const shots = [];
    const take = async (page, label, more = {}) => {
      const png = await page.screenshot({ timeout: 120_000, ...more });
      await writeFile(path.join(out, `${device}-${label}${night}.png`), png);
      shots.push({ label, png });
    };
    const finish = async (page, part) => { await page.context().close(); await contact(`${part}-${device}`, shots.splice(0), wide); };

    if (parts.some((part) => ['opening', 'slides', 'moves', 'sheet', 'present'].includes(part))) {
      const page = await open();
      await openScene(page, origin);
      const last = await page.evaluate(() => window.__table.last);
      const go = async (i) => {
        await page.evaluate((to) => window.__table.go(to), i);
        await still(page, i);
        await page.waitForTimeout(400);
        // A busy machine can be late with a fade.
        await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
        await page.waitForTimeout(200);
      };
      if (parts.includes('opening')) {
        for (const t of [0.6, 1.2, 2.1, 3.2, 4.2, 5.5, 7.2, 9.2, 9.8, 10.5, 12.6, 13.6]) { await still(page, 0, t); await take(page, `opening-${String(t).padStart(4, '0')}`); }
        await contact(`opening-${device}`, shots.splice(0), wide);
      }
      if (parts.includes('slides')) {
        // Enough to see the start, the middle and the end of the stack. --all takes each slide.
        const list = values.all ? Array.from({ length: last + 1 }, (_, i) => i) : [...new Set([0, 1, 2, 7, last - 1, last])];
        for (const i of list) { await go(i); await take(page, `slide-${String(i).padStart(2, '0')}`); }
        await contact(`slides-${device}`, shots.splice(0), wide);
      }
      if (parts.includes('moves')) {
        await go(Math.min(2, last));
        for (const step of [0, 0.12, 0.25, 0.4, 0.5, 0.62, 0.75, 0.9, 1]) { await still(page, Math.min(1, last - 1) + step); await take(page, `move-${step}`); }
        await contact(`moves-${device}`, shots.splice(0), wide);
      }
      if (parts.includes('present') && wide) {
        await go(Math.min(3, last));
        await page.keyboard.press('p');
        await still(page, Math.min(3, last));
        await take(page, 'present');
        await page.keyboard.press('Escape');
      }
      if (parts.includes('sheet')) { await page.keyboard.press('o'); await page.waitForTimeout(3000); await take(page, 'sheet'); }
      await finish(page, 'sheet');
    }
    if (parts.includes('draw')) {
      const page = await open();
      await openScene(page, origin, '#draw');
      await page.waitForFunction(() => document.querySelector('[data-pad="flip"]').disabled);
      await take(page, 'draw-0');
      await page.locator('[data-pad="example"]').click();
      await page.locator('[data-pad="flip"]').click();
      for (let i = 0; i < 3; i++) await page.locator('[data-pad="later"]').click();
      await page.waitForTimeout(800);
      await take(page, 'draw-1');
      const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-pad="save"]').click()]);
      await file.saveAs(path.join(out, 'example.gif'));
      await page.keyboard.press('ArrowRight');
      for (const p of [0.35, 0.55, 1]) { await still(page, (await page.evaluate(() => window.__table.last)) - 1 + p); await take(page, `draw-to-end-${p}`); }
      if (wide) {
        await page.keyboard.press('Home');
        await still(page, 0);
        const far = await page.evaluate(() => Math.min(6, window.__table.last));
        await page.locator('[data-stop="1"]').hover();
        await page.waitForTimeout(900);
        await take(page, 'peek');
        await page.mouse.down();
        await page.mouse.move(...await page.evaluate((i) => { const b = document.querySelector(`[data-stop="${i}"]`).getBoundingClientRect(); return [b.x - b.width * 0.05, b.y + 20]; }, far), { steps: 9 });
        await page.waitForTimeout(1200);
        await take(page, 'scrub');
        await page.mouse.up();
      }
      await finish(page, 'draw');
    }
    if (parts.includes('live')) {
      // The opening as it really runs, with its controls.
      const page = await open();
      await page.goto(`${origin}/?gl=software`);
      await page.locator('#opening-skip').waitFor();
      for (let i = 0; i < 4; i++) { await page.waitForTimeout(2500); await take(page, `live-${i}`); }
      await finish(page, 'live');
    }
    if (parts.includes('flat')) {
      // The page as a reader sees it without a graphics card.
      const page = await open({ reducedMotion: 'reduce' });
      await page.goto(`${origin}/?gl=off`);
      await page.waitForFunction(() => document.documentElement.dataset.ready === 'pages');
      await take(page, 'flat-0');
      for (let i = 1; i <= 3; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900); await take(page, `flat-${i}`); }
      await finish(page, 'flat');
    }
    if (parts.includes('plain')) {
      const page = await open({ javaScriptEnabled: false });
      await page.goto(origin);
      for (let i = 0; i < 4; i++) {
        await take(page, `plain-${i}`);
        await page.mouse.wheel(0, options.viewport.height * 0.9);
        await page.waitForTimeout(400);
      }
      await page.goto(`${origin}/missing/`);
      await take(page, '404');
      await finish(page, 'plain');
    }
    if (parts.includes('print') && device === chosen[0]) {
      const page = await open();
      await page.goto(`${origin}/?gl=off`);
      await page.waitForFunction(() => document.documentElement.dataset.ready);
      await page.evaluate(async () => {
        const images = [...document.querySelectorAll('.window img')];
        for (const image of images) image.loading = 'eager';
        await Promise.all(images.map((image) => image.decode()));
      });
      await page.pdf({ path: path.join(out, 'print.pdf'), preferCSSPageSize: true, printBackground: true });
      await page.context().close();
    }
  }
});
console.log(out);
