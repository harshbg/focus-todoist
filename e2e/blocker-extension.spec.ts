import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* The Deep Work Blocker extension itself (extension/, docs/focus/BLOCKER.md),
   loaded into Chromium: what the app's tab tells it reaches its worker, a
   blocked site lands on the reminder page, and the block lifts at its end.

   Extensions need Playwright's full Chromium (channel 'chromium'), not the
   headless shell. The test copy also runs its content script on localhost,
   on a bare page where the app would be, so no app code answers in between:
   the app is the source of truth and would set its own state at once. */

const BRIDGE = 'http://localhost:4173/bridge';

/** The one extension API the test calls, in the extension's worker. */
declare const chrome: {
  declarativeNetRequest: { testMatchOutcome(request: { url: string; type: 'main_frame' }): Promise<{ matchedRules: unknown[] }> };
};

let folder: string;
let context: BrowserContext;
let worker: Worker;
let app: Page;

test.beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'deep-work-blocker-'));
  cpSync('extension', folder, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
  manifest.content_scripts[0].matches.push('http://localhost/*');
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify(manifest));
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
  });
  worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
});

test.afterAll(async () => {
  await context?.close();
  rmSync(folder, { recursive: true, force: true });
});

async function openApp(): Promise<void> {
  app = await context.newPage();
  await app.route(BRIDGE, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Deep Work</title>' }));
  await app.goto(BRIDGE);
}

test.beforeEach(openApp);

test.afterEach(async () => {
  if (app.isClosed()) await openApp();
  await tell({ blocking: false, until: null, title: '', sites: [], appUrl: '' });
  for (const page of context.pages()) await page.close();
});

/** Says what src/focus/blocker.ts says, and waits for the extension's answer. */
function tell(state: object): Promise<{ version: string; blocking: boolean }> {
  return app.evaluate((message) => new Promise((resolve) => {
    const listen = (event: MessageEvent) => {
      if (event.data?.source !== 'deep-work-blocker' || event.data.blocking === null) return;
      window.removeEventListener('message', listen);
      resolve(event.data);
    };
    window.addEventListener('message', listen);
    window.postMessage({ source: 'deep-work-app', type: 'blocker', state: message }, window.location.origin);
  }), state);
}

const matched = (url: string) => worker.evaluate((address) => chrome.declarativeNetRequest
  .testMatchOutcome({ url: address, type: 'main_frame' })
  .then((outcome) => outcome.matchedRules.length), url);

test('a blocked site shows the task and the time left, and only the app is offered as the way back', async () => {
  const answer = await tell({
    blocking: true, sites: ['distracting.test'], until: Date.now() + 25 * 60_000,
    // Whatever a message says, "Back to your task" leads to the app.
    title: 'Write the quarterly report', appUrl: 'https://elsewhere.test/',
  });
  expect(answer).toMatchObject({ blocking: true, version: JSON.parse(readFileSync('extension/manifest.json', 'utf8')).version });
  expect(await matched('https://www.distracting.test/watch?v=1')).toBe(1);
  // Only page loads on the chosen sites: other sites, and the app, stay open.
  expect(await matched('https://elsewhere.test/')).toBe(0);
  expect(await matched('https://todo.harshgupta.com/')).toBe(0);

  const site = await context.newPage();
  await site.goto('https://www.distracting.test/watch?v=1');
  await expect(site).toHaveURL(/^chrome-extension:\/\/[a-p]{32}\/blocked\.html\?/);
  await expect(site.locator('#title')).toHaveText('Write the quarterly report');
  await expect(site.locator('#clock')).toHaveText(/^2[45]:\d\d$/);
  await expect(site.locator('#site')).toHaveText('distracting.test');
  await expect(site.locator('#back')).toHaveAttribute('href', 'https://todo.harshgupta.com/#/sidecar');

  // The toolbar button says what is blocked, and until when.
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
  await expect(popup.locator('#status')).toContainText('Write the quarterly report');
  await expect(popup.locator('#sites')).toHaveText('distracting.test');

  // The app ends the block: nothing is blocked any more.
  expect(await tell({ blocking: false, until: null, title: '', sites: ['distracting.test'], appUrl: '' })).toMatchObject({ blocking: false });
  expect(await matched('https://www.distracting.test/')).toBe(0);
});

test('a block ends at its end time on its own, even with the app tab gone', async () => {
  await tell({ blocking: true, sites: ['distracting.test'], until: Date.now() + 3000, title: 'Short block', appUrl: 'https://todo.harshgupta.com/' });
  const site = await context.newPage();
  await site.goto('https://distracting.test/article?id=7&ref=x');
  await expect(site.locator('#title')).toHaveText('Short block');
  await app.close();

  // The page counts down, then offers the address that was asked for, whole.
  await expect(site.locator('#kicker')).toHaveText('Block finished', { timeout: 10_000 });
  await expect(site.locator('#again')).toHaveAttribute('href', 'https://distracting.test/article?id=7&ref=x');
  // The worker's alarm lifts the rule.
  await expect.poll(() => matched('https://distracting.test/'), { timeout: 45_000 }).toBe(0);
});
