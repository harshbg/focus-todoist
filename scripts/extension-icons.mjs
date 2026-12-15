/*
 * Draws the extension's icons from the app's own (public/icon.svg), with the
 * Chromium the end-to-end tests already use, so no image tool is needed. Run
 * it again when the app icon changes: `node scripts/extension-icons.mjs`.
 *
 * 16, 32 and 48 fill their square: the toolbar and the extensions page show
 * them small. 128 is the install and store icon, which the Chrome Web Store
 * wants as 96px of artwork in 16px of transparent margin.
 */
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const sizes = [
  { size: 16, art: 16 },
  { size: 32, art: 32 },
  { size: 48, art: 48 },
  { size: 128, art: 96 },
];

const browser = await chromium.launch();
try {
  for (const { size, art } of sizes) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><style>
      html, body { margin: 0; background: transparent; }
      body { width: ${size}px; height: ${size}px; display: grid; place-items: center; }
      svg { width: ${art}px; height: ${art}px; display: block; }
    </style>${svg}`);
    await page.screenshot({ path: new URL(`../extension/icon-${size}.png`, import.meta.url).pathname, omitBackground: true });
    await page.close();
    console.log(`extension/icon-${size}.png`);
  }
} finally {
  await browser.close();
}
