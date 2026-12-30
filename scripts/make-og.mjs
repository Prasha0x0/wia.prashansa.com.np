// The Open Graph picture: a photo of the real scene, 1200 x 630, with the words of the first slide.
//   npm run build && npm run og && npm run build
import path from 'node:path';
import sharp from 'sharp';
import { base, openScene, still, withBrowser } from './browser.mjs';

await withBrowser(process.argv.includes('--samples'), async (origin, browser) => {
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, colorScheme: 'light', bypassCSP: true });
  const page = await context.newPage();
  page.setDefaultTimeout(180_000);
  await openScene(page, origin);
  await page.addStyleTag({ content: `
    .head, .bar, .show-tools, .opening-tools, #start .links, #start .small, #start .summary ~ .summary { display: none !important; }
    html.js .slide { --pic: 684px; inset: 0; padding: 0 82px 0 34px; column-gap: 28px; }
    html.js .slide .window { margin-top: 5%; margin-bottom: 15%; }
    html.js .slide .card { padding: 50px 30px 32px; }
    #start h1 { font-size: 47px; } #start .tagline { font-size: 21px; } #start .summary { font-size: 18px; }
    * { transition: none !important; }` });
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  await still(page, 0);
  const png = await page.screenshot({ timeout: 180_000 });
  const file = path.join(base, 'public/og.jpg');
  const { size } = await sharp(png).resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toFile(file);
  console.log(`${file} ${Math.round(size / 1024)} KB`);
});
