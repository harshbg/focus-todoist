import { go } from './demo';
import { expect, test } from './deep-work';

/* "Block distracting sites" in Settings → Work & Personal
   (src/focus/views/BlockerSettings.tsx) and the bridge to the extension
   (src/focus/blocker.ts, docs/focus/BLOCKER.md). */

type Posted = { source?: string; type?: string; state?: { blocking?: boolean } };

test('the site list takes what is pasted, offers common sites, and the extension can be downloaded', async ({ focusDemo: page }) => {
  await go(page, '#/settings');
  const section = page.locator('#modes');
  await expect(section.getByRole('heading', { name: 'Block distracting sites' })).toBeVisible();

  // An empty list offers the common ones.
  const suggest = section.locator('.blk-suggest');
  await expect(suggest).toContainText('Common ones:');
  await suggest.getByRole('button', { name: '+ reddit.com' }).click();
  await expect(suggest).toHaveCount(0);

  // A pasted address becomes its bare domain, and a repeat is kept once.
  const field = section.getByRole('textbox', { name: 'Add a site' });
  await field.fill('https://www.YouTube.com/watch?v=1');
  await field.press('Enter');
  await field.fill('youtube.com, not a site');
  await field.press('Enter');
  // The sites' chips, not the lanes editor's above them: each has a Stop blocking button.
  const chips = section.locator('.pill', { has: page.getByRole('button', { name: /^Stop blocking / }) });
  await expect(chips).toHaveText(['reddit.com×', 'youtube.com×']);
  await expect(field).toHaveValue('');

  await section.getByRole('button', { name: 'Stop blocking reddit.com' }).click();
  await expect(chips).toHaveText(['youtube.com×']);

  // Not installed: the download and the steps to add it.
  await expect(section).toContainText('It is not in this browser yet.');
  const download = section.getByRole('link', { name: 'Download the extension' });
  await expect(download).toHaveAttribute('href', /\/deep-work-blocker\.zip$/);
  const zip = await page.request.get(await download.getAttribute('href') ?? '');
  expect(zip.status()).toBe(200);
  expect((await zip.body()).subarray(0, 2).toString()).toBe('PK');
});

test('the extension is found when it answers, and the demo never asks it to block', async ({ focusDemo: page }) => {
  // Everything the app says to the extension, as the extension's content script would hear it.
  await page.evaluate(() => {
    const said: Posted[] = [];
    (window as unknown as { said: Posted[] }).said = said;
    window.addEventListener('message', (event: MessageEvent<Posted>) => {
      if (event.data?.source === 'deep-work-app') said.push(event.data);
    });
  });

  await go(page, '#/settings');
  const section = page.locator('#modes');
  await section.getByRole('button', { name: '+ youtube.com' }).click();
  await page.evaluate(() => window.postMessage({ source: 'deep-work-blocker', version: '1.2.0', blocking: false }, window.location.origin));
  await expect(section).toContainText('Connected in this browser (version 1.2.0).');
  await expect(section.locator('.blk-status')).toHaveText('Ready: the next focus block will block your sites.');
  await expect(section.getByRole('link', { name: 'Download the extension' })).toHaveCount(0);

  // A block runs in the demo, with a site listed: the state goes out, never blocking.
  await go(page, '#/focus');
  await page.locator('.fv-pick input').click();
  await page.locator('.fv-pick .fx-suggest li button').first().click();
  await page.locator('.fv-bar--idle button[type="submit"]').click();
  await expect(page.locator('.fv-time')).toHaveText(/^\d\d:\d\d$/);

  const said = await page.evaluate(() => (window as unknown as { said: Posted[] }).said);
  const states = said.filter((message) => message.type === 'blocker');
  expect(states.length).toBeGreaterThan(0);
  expect(states.every((message) => message.state?.blocking === false)).toBe(true);
});
