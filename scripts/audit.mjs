// Checks the built page in a real browser.
//   node scripts/audit.mjs [--samples] [--only deck,axe,layout,plain,print,lighthouse]
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import AxeBuilder from '@axe-core/playwright';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import { PDFDocument } from 'pdf-lib';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { base, devices, folder, openScene, still, withBrowser } from './browser.mjs';
import { serve } from './serve.mjs';
import { start } from '../src/data/copy.ts';

const { values } = parseArgs({ options: { samples: { type: 'boolean', default: false }, only: { type: 'string' } } });
const parts = values.only?.split(',') ?? ['deck', 'axe', 'layout', 'plain', 'print', 'lighthouse'];
const { projects } = JSON.parse(await readFile(path.join(base, values.samples ? 'tests/fixtures/deck' : 'src/data', 'projects.json'), 'utf8'));
assert.ok(projects.length > 1, 'The audit needs at least two projects. Use --samples.');
const last = projects.length + 2;
const reports = path.join(base, 'reports');
await mkdir(reports, { recursive: true });

const failed = [];
async function check(name, run) {
  try { await run(); console.log(`ok    ${name}`); } catch (error) {
    failed.push(name);
    console.error(`FAIL  ${name}\n      ${error.message.split('\n').slice(0, 6).join('\n      ')}`);
  }
}

/** A page that fails for each error, each failed request and each request to another host. */
async function visit(browser, origin, options, work) {
  const context = await browser.newContext({ colorScheme: 'light', serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', (request) => { if (/^https?:/.test(request.url()) && !request.url().startsWith(origin)) errors.push(`Request to ${request.url()}`); });
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  try {
    await work(page);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}
const pages = async (page, origin, hash = '') => {
  await page.goto(`${origin}/?gl=off${hash}`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'pages');
};
const open = (page) => page.evaluate(() => [...document.querySelectorAll('[data-on]')].map((el) => el.id).join());
const settled = (page) => page.waitForTimeout(650);

async function deck(browser, origin) {
  const first = projects[0].slug, second = projects[1].slug, third = projects[2]?.slug ?? 'end';
  await check('keys, buttons, links and history', () => visit(browser, origin, devices.desktop, async (page) => {
    await pages(page, origin);
    assert.equal(await open(page), 'start');
    await page.keyboard.press('ArrowRight');
    assert.equal(await open(page), first);
    assert.equal(new URL(page.url()).hash, `#${first}`);
    await page.keyboard.press('Space');
    assert.equal(await open(page), second);
    await page.keyboard.press('Shift+Space');
    assert.equal(await open(page), first);
    await page.keyboard.press('End');
    assert.equal(await open(page), 'end');
    assert.ok(await page.locator('#next').isDisabled());
    await page.keyboard.press('Home');
    assert.equal(await open(page), 'start');
    await page.locator('#next').click();
    assert.equal(await open(page), first);
    await page.locator('[data-stop="2"]').click();
    assert.equal(await open(page), second);
    await page.goBack();
    await page.waitForFunction((id) => document.querySelector('[data-on]').id === id, first);
    assert.equal(await page.locator('[aria-current]').count(), 1);
    assert.match(await page.locator('#live').textContent(), /1 of/);
  }));
  await check('a deep link opens its slide', () => visit(browser, origin, devices.phone, async (page) => {
    await pages(page, origin, `#${second}`);
    assert.equal(await open(page), second);
  }));
  await check('the exposure sheet: key O, focus, a link and Escape', () => visit(browser, origin, devices.desktop, async (page) => {
    await pages(page, origin);
    await page.keyboard.press('o');
    await page.getByRole('dialog').waitFor();
    assert.equal(await page.locator('#sheet tbody tr').count(), projects.length);
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0);
    await page.locator('#open-sheet').click();
    await page.locator(`#sheet th a[href="#${second}"]`).click();
    assert.equal(await open(page), second);
    assert.equal(await page.evaluate(() => document.activeElement.id), `${second}-title`);
    // The letter keys can be switched off.
    await page.keyboard.press('o');
    await page.locator('#letters').uncheck();
    await page.locator('#sheet-close').click();
    await page.keyboard.press('o');
    assert.equal(await page.getByRole('dialog').count(), 0);
  }));
  await check('present mode and full screen', () => visit(browser, origin, devices.desktop, async (page) => {
    await pages(page, origin, `#${first}`);
    await page.keyboard.press('p');
    assert.equal(await page.locator('#bar').isVisible(), false);
    await page.keyboard.press('ArrowRight');
    assert.equal(await open(page), second);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#bar').isVisible(), true);
    await page.keyboard.press('f');
    await page.waitForFunction(() => document.fullscreenElement);
    await page.keyboard.press('f');
    await page.waitForFunction(() => !document.fullscreenElement);
  }));
  await check('the credits: off at first, on by the switch, behind the last slide and on paper', () => visit(browser, origin, devices.desktop, async (page) => {
    const credits = page.locator('#credits');
    await pages(page, origin, '#end');
    await page.keyboard.press('ArrowRight');
    assert.equal(await credits.isVisible(), false, 'Not on the normal page');
    await page.keyboard.press('p');
    await page.keyboard.press('ArrowRight');
    assert.equal(await credits.isVisible(), false, 'Off at first');
    await page.keyboard.press('s');
    assert.equal(await page.locator('#thanks-toggle').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('ArrowRight');
    await credits.waitFor();
    assert.equal(await credits.locator('img').count(), 3);
    await page.waitForFunction(() => [...document.querySelectorAll('#credits img')].every((image) => image.naturalWidth > 0));
    // While they roll in, their colours are still faint.
    await page.waitForFunction(() => document.querySelector('.credits-roll').getAnimations().every((one) => one.playState === 'finished'));
    const { violations } = await new AxeBuilder({ page }).include('#credits').analyze();
    assert.deepEqual(violations.map((item) => item.id), []);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await credits.isVisible(), false);
    assert.equal(await open(page), 'end');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    assert.equal(await credits.isVisible(), false, 'The end of the presentation closes them');
    const pdf = await PDFDocument.load(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
    assert.equal(pdf.getPageCount(), projects.length + 3);
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-thanks'), '', 'The choice stays');
  }));
  await check('one turn of the wheel is one slide', () => visit(browser, origin, devices.desktop, async (page) => {
    await pages(page, origin);
    await page.mouse.move(1000, 300);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 60);
    assert.equal(await open(page), first);
    await page.waitForTimeout(900);
    await page.mouse.wheel(0, 120);
    await settled(page);
    assert.equal(await open(page), second);
  }));
  await check('swipe', () => visit(browser, origin, devices.phone, async (page) => {
    await pages(page, origin);
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (from, to) => {
      const at = (x) => [{ x, y: 260 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / 8) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settled(page);
    };
    await swipe(330, 90);
    assert.equal(await open(page), first);
    await swipe(90, 330);
    assert.equal(await open(page), 'start');
  }));
  const film = projects.findIndex((project) => values.samples ? ['sample-01', 'sample-02', 'sample-03'].includes(project.slug) : true);
  await check('only the film of the open slide plays, and it stops with its button', () => visit(browser, origin, devices.desktop, async (page) => {
    await pages(page, origin, `#${projects[film].slug}`);
    if (!(await page.locator(`#${projects[film].slug} [data-loop-toggle]`).count())) { console.log('      no loop in the first card, not tested'); return; }
    const playing = () => page.evaluate(() => [...document.querySelectorAll('video')].filter((video) => !video.paused).map((video) => video.closest('[data-slide]').id));
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.1);
    assert.deepEqual(await playing(), [projects[film].slug]);
    await page.locator(`#${projects[film].slug} [data-loop-toggle]`).click();
    assert.deepEqual(await playing(), []);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(1200);
    assert.deepEqual(await playing(), [], 'The pause also counts for the next slide');
    assert.ok(await page.locator('video').count() <= 1);
  }));
  await check('the opening and the films also play when the system asks for less motion', () => visit(browser, origin, { ...devices.desktop, reducedMotion: 'reduce' }, async (page) => {
    await page.goto(`${origin}/?gl=off#${first}`);
    await page.waitForFunction(() => [...document.querySelectorAll('video')].some((video) => !video.paused && video.currentTime > 0), null, { timeout: 30_000 });
    assert.ok(await page.locator(`#${first} [data-loop-toggle]`).isVisible(), 'The film can be paused');
    await page.goto('about:blank');
    await page.goto(`${origin}/?gl=software`);
    await page.locator('#opening-pause').waitFor({ timeout: 120_000 });
  }));
  await check('the opening plays, stops, goes on and ends with skip', () => visit(browser, origin, devices.desktop, async (page) => {
    await page.goto(`${origin}/?gl=software`);
    await page.locator('#opening-skip').waitFor({ timeout: 120_000 });
    await page.locator('#opening-pause').click();
    assert.equal(await page.locator('#opening-pause').textContent(), 'Go on');
    await page.locator('#opening-pause').click();
    await page.locator('#opening-skip').click();
    await page.locator('#opening-again').waitFor();
    await page.keyboard.press('ArrowRight');
    assert.equal(await open(page), first);
  }));
  for (const [gl, device] of [['off', 'desktop'], ['software', 'desktop'], ['off', 'phone']]) await check(`drawing: sheets, flip, GIF and memory (${device}, WebGL ${gl})`, () => visit(browser, origin, devices[device], async (page) => {
    await page.goto(`${origin}/?gl=${gl}#draw`);
    await page.waitForFunction(() => document.documentElement.dataset.ready && !document.querySelector('[data-pad-hint]').hidden && !document.documentElement.hasAttribute('data-moving'), null, { timeout: 120_000 });
    const button = (name) => page.locator(`[data-pad="${name}"]`);
    await page.waitForFunction(() => document.querySelector('[data-pad="flip"]').disabled);
    const box = await page.locator('.pad canvas').boundingBox();
    const line = async (y) => {
      await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * y, { steps: 8 });
      await page.mouse.up();
    };
    // The darkest pixel at a height, as red and blue. The place lies between the lines of the field chart.
    const pixel = (y) => page.evaluate((at) => {
      const el = document.querySelector('.pad canvas');
      const { data } = el.getContext('2d').getImageData(el.width * 0.385 - 12, el.height * at - 12, 24, 24);
      let r = 255, b = 255;
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 2] < r + b) { r = data[i]; b = data[i + 2]; }
      return [r, b];
    }, y);
    await line(0.3);
    assert.ok((await pixel(0.3))[0] < 110, 'the pencil line is there');
    assert.equal(await open(page), 'draw', 'drawing does not turn the page');
    await button('add').click();
    const [r, b] = await pixel(0.3);
    assert.ok(r > b + 25 && r > 150, `the sheet before is red, not ${r}, ${b}`);
    await line(0.7);
    assert.match(await page.locator('[data-pad-count]').textContent(), /2 of 2/);
    await button('flip').click();
    await page.waitForFunction(() => document.querySelector('[data-flips]'));
    await button('flip').click();
    const [download] = await Promise.all([page.waitForEvent('download'), button('save').click()]);
    const file = path.join(reports, `flipbook-${device}-${gl}.gif`);
    await download.saveAs(file);
    const { pages: frames, width } = await sharp(file, { pages: -1 }).metadata();
    assert.deepEqual([frames, width], [2, 640]);
    await page.reload();
    await page.waitForFunction(() => /of 2/.test(document.querySelector('[data-pad-count]').textContent), null, { timeout: 60_000 });
    await button('example').click();
    assert.match(await page.locator('[data-pad-count]').textContent(), /of 12/);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => !document.querySelector('[data-flips]'));
    assert.equal(await open(page), 'end');
  }));
  await check('pulling along the timing chart', () => visit(browser, origin, devices.desktop, async (page) => {
    await pages(page, origin);
    const at = async (i) => { const b = await page.locator(`[data-stop="${i}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    await page.mouse.move(...await at(0));
    assert.ok(await page.locator('#peek').isVisible());
    await page.mouse.down();
    await page.mouse.move(...await at(2), { steps: 12 });
    await page.mouse.up();
    assert.equal(await open(page), second);
    assert.equal(await page.locator('#peek').isVisible(), false);
  }));
  await check('the scene starts on a deep link and fills the window',() => visit(browser, origin, devices.desktop, async (page) => {
    await openScene(page, origin, `#${third}`);
    await still(page, Math.min(3, last));
    const size = await page.evaluate(() => { const c = document.querySelector('#scene').getBoundingClientRect(); return [c.width, c.height, innerWidth, innerHeight]; });
    assert.deepEqual(size.slice(0, 2), size.slice(2));
  }));
}

async function axe(browser, origin) {
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
  for (const colorScheme of ['light', 'dark']) for (const device of ['desktop', 'phone']) {
    await check(`axe ${device} ${colorScheme}`, () => visit(browser, origin, { ...devices[device], colorScheme }, async (page) => {
      const scan = async (state) => {
        await settled(page);
        const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
        if (violations.length) {
          await writeFile(path.join(reports, `axe-${device}-${colorScheme}-${state}.json`), JSON.stringify(violations, null, 2));
          throw new Error(`${state}: ${violations.map((item) => `${item.id} (${item.nodes[0].target})`).join(', ')}`);
        }
      };
      await pages(page, origin);
      await scan('start');
      for (const state of ['first', 'second']) { await page.keyboard.press('ArrowRight'); await scan(state); }
      await page.keyboard.press('End');
      await scan('end');
      await page.keyboard.press('ArrowLeft');
      await page.locator('[data-pad="example"]').click();
      await page.locator('[data-pad="flip"]').click();
      await scan('draw');
      await page.keyboard.press('o');
      await scan('sheet');
    }));
  }
  await check('axe without scripts and 404', async () => {
    for (const address of ['/', '/404.html']) {
      const context = await browser.newContext(devices.desktop);
      const page = await context.newPage();
      // Without the deck class this is the plain page. axe itself needs scripts.
      await page.route('**/init.js', (route) => route.fulfill({ body: '', contentType: 'text/javascript' }));
      await page.route('**/_astro/*.js', (route) => route.fulfill({ body: '', contentType: 'text/javascript' }));
      await page.goto(origin + address);
      const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
      await context.close();
      assert.deepEqual(violations.map((item) => `${address} ${item.id} (${item.nodes[0].target})`), []);
    }
  });
}

async function layout(browser, origin) {
  const sizes = [[320, 568], [360, 740], [390, 844], [768, 1024], [844, 390], [1024, 768], [1280, 720], [1440, 900], [1920, 1080]];
  for (const [width, height] of sizes) {
    await check(`layout ${width} x ${height}`, () => visit(browser, origin, { viewport: { width, height }, reducedMotion: 'reduce' }, async (page) => {
      await pages(page, origin);
      for (let i = 0; i <= last; i++) {
        const found = await page.evaluate(() => {
          const slide = document.querySelector('[data-on]'), card = slide.querySelector('.card'), cel = slide.querySelector('.cel').getBoundingClientRect();
          const wide = [document.documentElement, document.body, slide, card, document.querySelector('#bar'), document.querySelector('.head')]
            .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth).map((el) => el.id || el.className);
          return { wide, cel: { left: cel.left, right: cel.right, top: cel.top, width: cel.width }, id: slide.id };
        });
        assert.deepEqual(found.wide, [], `${found.id} is wider than its box`);
        assert.ok(found.cel.left >= 0 && found.cel.right <= width && found.cel.top >= 0 && found.cel.width > 180, `${found.id}: the cel is at ${JSON.stringify(found.cel)}`);
        await page.keyboard.press('PageDown');
      }
      await page.keyboard.press('o');
      const sheet = await page.evaluate(() => { const el = document.querySelector('#sheet'); return el.scrollWidth - el.clientWidth; });
      assert.ok(sheet <= 1, `the sheet is ${sheet}px too wide`);
    }));
  }
}

async function plain(browser, origin) {
  await check('without scripts: all words, pictures and links', () => visit(browser, origin, { ...devices.phone, javaScriptEnabled: false }, async (page) => {
    await page.goto(origin);
    const words = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    for (const project of projects) {
      for (const text of [project.title, project.tagline, project.summary, project.limits, ...project.facts.flatMap((fact) => [fact.label, fact.value])]) {
        assert.ok(words.includes(text.replace(/\s+/g, ' ')), `${project.slug}: "${text}" is missing`);
      }
      for (const url of Object.values(project.links)) assert.equal(await page.locator(`#${project.slug} a[href="${url}"]`).count(), 1, url);
      assert.ok(await page.locator(`#${project.slug} .cel img`).isVisible());
    }
    assert.ok(await page.locator('#sheet').isVisible());
    assert.ok(words.includes(start.personal));
  }));
  await check('without WebGL: the page shows its own pictures', () => visit(browser, origin, devices.desktop, async (page) => {
    await pages(page, origin, `#${projects[0].slug}`);
    await settled(page);
    assert.equal(await page.locator('#scene').count(), 0);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-on] .cel')).opacity), '1');
  }));
  await check('status and headers', async () => {
    const page = await fetch(origin);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    assert.doesNotMatch(page.headers.get('content-security-policy'), /unsafe/);
    assert.equal((await fetch(`${origin}/nothing/`)).status, 404);
  });
}

async function print(browser, origin) {
  for (const javaScriptEnabled of [true, false]) {
    await check(`print ${javaScriptEnabled ? 'with' : 'without'} scripts: the cover, the sheet and one slide for each project`, async () => {
      const context = await browser.newContext({ ...devices.desktop, javaScriptEnabled });
      const page = await context.newPage();
      await page.goto(`${origin}/?gl=off`, { waitUntil: 'networkidle' });
      const file = path.join(reports, `print-${javaScriptEnabled ? 'deck' : 'plain'}.pdf`);
      const pdf = await PDFDocument.load(await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true }));
      await context.close();
      assert.equal(pdf.getPageCount(), projects.length + 2);
      for (const slide of pdf.getPages()) assert.ok(Math.abs(slide.getWidth() / slide.getHeight() - 297 / 167) < 0.01, 'a slide is wide');
    });
  }
}

async function scores() {
  const gates = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 95 };
  // The test deck asks search engines to stay away, so its score for search is low on purpose.
  if (values.samples) delete gates.seo;
  const server = await serve(folder(values.samples));
  try {
    for (const device of ['mobile', 'desktop']) await check(`lighthouse ${device}`, async () => {
      const runs = [];
      for (let i = 0; i < 3; i++) {
        const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless', '--disable-dev-shm-usage', ...(process.getuid?.() === 0 || process.env.CI ? ['--no-sandbox'] : [])] });
        try {
          const { lhr } = await lighthouse(server.origin, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: Object.keys(gates) }, device === 'desktop' ? desktopConfig : undefined);
          await writeFile(path.join(reports, `lighthouse-${device}-${i + 1}.json`), JSON.stringify(lhr));
          runs.push(lhr.categories);
        } finally { await chrome.kill(); }
      }
      const result = Object.keys(gates).map((name) => [name, Math.round(100 * runs.map((run) => run[name].score).sort((a, b) => a - b)[1])]);
      console.log(`      ${result.map(([name, score]) => `${name} ${score}`).join(', ')}`);
      for (const [name, score] of result) assert.ok(score >= gates[name], `${name} is ${score}, the gate is ${gates[name]}`);
    });
  } finally { await server.close(); }
}

const work = { deck, axe, layout, plain, print };
for (const part of parts.filter((name) => name !== 'lighthouse')) {
  if (!work[part]) throw new Error(`Unknown part ${part}`);
  await withBrowser(values.samples, (origin, browser) => work[part](browser, origin));
}
if (parts.includes('lighthouse')) await scores();
console.log(failed.length ? `${failed.length} checks failed` : 'All checks passed');
if (failed.length) process.exitCode = 1;
