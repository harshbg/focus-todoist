/*
 * The Chrome Web Store images for the Deep Work Blocker (docs/focus/BLOCKER.md),
 * drawn from the extension's own pages and the app's demo, into dist/store/.
 * Never committed: they are rebuilt from the code whenever the listing needs them.
 *
 *   npm run build && node scripts/store-assets.mjs
 *
 * Screenshots are 1280x800; the small promo tile is 440x280 and the marquee
 * 1400x560, the sizes the store asks for.
 */
/* global window, document, location, getComputedStyle -- inside page.evaluate, which runs in the page. */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const OUT = new URL('../dist/store/', import.meta.url);
const PORT = 4174;
const APP = `http://localhost:${PORT}/`;
const BLOCKED = pathToFileURL(new URL('../extension/blocked.html', import.meta.url).pathname).href;
const ICON = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
mkdirSync(OUT, { recursive: true });
const out = (name) => new URL(name, OUT).pathname;

const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch();
try {
  for (let tries = 0; ; tries += 1) {
    try { if ((await fetch(APP)).ok) break; } catch { /* Not up yet. */ }
    if (tries > 60) throw new Error('vite preview did not start: run `npm run build` first.');
    await wait(500);
  }

  // 1, 2, 5: the page a blocked site shows, at twice the size so it reads in the listing.
  const blocked = async (name, scheme, until) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 2, colorScheme: scheme });
    const query = new URLSearchParams({ until: String(until), title: 'Write the quarterly report', app: 'https://todo.harshgupta.com/' });
    await page.goto(`${BLOCKED}?${query}&from=https://www.youtube.com/watch?v=dQw4w9WgXcQ`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: out(name) });
    await page.close();
  };
  await blocked('screenshot-1-blocked.png', 'light', Date.now() + 18 * 60_000 + 24_000);
  await blocked('screenshot-2-blocked-dark.png', 'dark', Date.now() + 42 * 60_000 + 7_000);
  await blocked('screenshot-5-finished.png', 'light', Date.now() - 1000);

  // 3, 4: the app, on its demo account.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', reducedMotion: 'reduce' });
  await context.addInitScript(() => { localStorage.setItem('skipSetup', '1'); localStorage.setItem('tde.mode', 'work'); });
  const page = await context.newPage();
  await page.goto(APP);
  await page.getByRole('button', { name: /^(Explore with demo data|Try the demo)$/ }).first().click();
  await page.locator('[data-task-id]').first().waitFor();

  await page.evaluate(() => { location.hash = '#/settings'; });
  const section = page.locator('#modes');
  await section.getByRole('heading', { name: 'Block distracting sites' }).scrollIntoViewIfNeeded();
  for (const site of ['youtube.com', 'x.com', 'reddit.com', 'news.ycombinator.com']) {
    await section.getByRole('textbox', { name: 'Add a site' }).fill(site);
    await section.getByRole('textbox', { name: 'Add a site' }).press('Enter');
  }
  // As the installed extension answers the app.
  await page.evaluate(() => window.postMessage({ source: 'deep-work-blocker', version: '1.1.0', blocking: false }, window.location.origin));
  await section.getByText('Ready: the next focus block will block your sites.').waitFor();
  // The heading near the top, with some room above it.
  await section.getByRole('heading', { name: 'Block distracting sites' }).evaluate((heading) => {
    heading.scrollIntoView({ block: 'start' });
    let box = heading.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    (box ?? document.scrollingElement)?.scrollBy(0, -56);
  });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('screenshot-3-settings.png') });

  await page.evaluate(() => { location.hash = '#/focus'; });
  await page.locator('.fv-pick input').click();
  await page.locator('.fv-pick .fx-suggest li button').first().click();
  await page.locator('.fv-bar--idle button[type="submit"]').click();
  await page.locator('.fv-time').waitFor();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out('screenshot-4-focus.png') });
  await context.close();

  // The promo tiles: the app's eclipse, the name, and what it does.
  const tile = async (name, width, height, scale) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><style>
      html, body { margin: 0; height: 100%; }
      body { display: flex; align-items: center; gap: ${28 * scale}px; padding: 0 ${44 * scale}px; box-sizing: border-box;
        background: radial-gradient(circle at 22% 50%, #1d2633 0%, #0f141a 62%); color: #f3e9d2;
        font-family: Inter, -apple-system, "Segoe UI", sans-serif; }
      svg { width: ${108 * scale}px; height: ${108 * scale}px; flex: none; }
      h1 { margin: 0; font-size: ${30 * scale}px; letter-spacing: -0.02em; line-height: 1.1; }
      p { margin: ${10 * scale}px 0 0; font-size: ${15 * scale}px; line-height: 1.4; color: #d8c9a6; max-width: ${250 * scale}px; }
    </style>${ICON}<div><h1>Deep Work Blocker</h1><p>Distracting sites stay closed while your focus block runs.</p></div>`);
    await page.screenshot({ path: out(name) });
    await page.close();
  };
  await tile('promo-small-440x280.png', 440, 280, 1);
  await tile('promo-marquee-1400x560.png', 1400, 560, 2);
} finally {
  await browser.close();
  preview.kill();
}
console.log(`Store images in ${OUT.pathname}`);
