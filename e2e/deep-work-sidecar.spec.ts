import type { Page } from '@playwright/test';
import { go, rows } from './demo';
import { expect, minutesPass, test } from './deep-work';

/* The sidecar (src/focus/views/Sidecar.tsx) and the Start focus buttons on a
   task's row and in its panel (src/focus/views/StartFocus.tsx). */

async function openSidecar(page: Page): Promise<void> {
  // The sidecar is a page of its own, without the app's frame around it.
  await page.evaluate(() => { window.location.hash = '#/sidecar'; });
  await expect(page.locator('.fx-sc')).toBeVisible();
}

test('the sidecar picks a task, runs it, fills a tall window, and Escape saves it', async ({ focusDemo: page }) => {
  await page.setViewportSize({ width: 1280, height: 1100 });
  await openSidecar(page);
  await expect(page.locator('.fx-sc-card')).toContainText('Ready when you are');

  // "Pick a task below" leads to the field, which offers the tasks.
  await page.getByRole('button', { name: 'Pick a task below' }).click();
  await expect(page.locator('.fx-sc-pick input')).toBeFocused();
  await page.locator('.fx-sc-pick .fx-suggest li button').first().click();
  await page.locator('.fx-sc-card .fx-sc-btn--go').first().click();

  const clock = page.getByRole('timer');
  await expect(clock).toHaveText('30:00');
  await expect(page.locator('.fx-sc-running')).not.toBeEmpty();
  // The scene takes the height the window gives it, not a thin strip.
  const scene = await page.locator('.px-scene').boundingBox();
  expect(scene!.height).toBeGreaterThan(1100 * 0.5);

  await minutesPass(page, 10);
  await expect(clock).toHaveText('20:00');
  await expect(page.getByRole('button', { name: 'Save 10 min & end' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.fx-sc-eyebrow')).toHaveText('Block complete');
  await expect(clock).toHaveText('00:00');
  await expect(page.locator('.fx-sc-card--done')).toContainText('Block logged');
});

test('the Start focus menu of the lowest row opens above it, inside the window', async ({ focusDemo: page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await go(page, '#/week');
  const bottoms = await rows(page).evaluateAll((all) => all.map((row) => row.getBoundingClientRect().bottom));
  const lowest = rows(page).nth(bottoms.findLastIndex((bottom) => bottom < 600));
  await lowest.hover();
  const button = lowest.getByRole('button', { name: 'Start focus' });
  await button.click();
  const menu = page.getByRole('menu', { name: 'Start focus' });
  await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(600);
  expect(box.y + box.height).toBeLessThanOrEqual((await button.boundingBox())!.y);
});

test('Start focus on a task row asks how long, starts the block and opens the sidecar on it', async ({ focusDemo: page }) => {
  await go(page, '#/week');
  const first = rows(page).first();
  const title = (await first.locator('.ttitle').innerText()).trim();
  await first.hover();
  await first.getByRole('button', { name: 'Start focus' }).click();
  const menu = page.getByRole('menu', { name: 'Start focus' });
  await expect(menu).toContainText('Focus for how long?');
  await menu.getByRole('menuitem').first().click();

  await expect(page).toHaveURL(/#\/sidecar\?task=/);
  await expect(page.locator('.fx-sc-running')).toContainText(title.slice(0, 15));
  await expect(page.getByRole('timer')).toHaveText(/^\d\d:\d\d$/);
});

test('on the Focus page, Start focus on an Up next row starts it there', async ({ focusDemo: page }) => {
  await go(page, '#/focus');
  const first = page.locator('.fv-tasks [data-task-id]').first();
  await first.hover();
  await first.getByRole('button', { name: 'Start focus' }).click();
  await page.getByRole('menu', { name: 'Start focus' }).getByRole('menuitem').first().click();
  await expect(page).toHaveURL(/#\/focus$/);
  await expect(page.locator('.fv-time')).toBeVisible();

  // While it runs, no other block can be started from a row.
  const second = page.locator('.fv-tasks [data-task-id]').nth(1);
  await second.hover();
  await expect(second.getByRole('button', { name: 'A focus block is already running' })).toBeDisabled();
});

test('the task panel offers Start focus and Plan a focus block', async ({ focusDemo: page }) => {
  await go(page, '#/week');
  await rows(page).first().locator('.ttitle').click();
  const panel = page.locator('.detail-side');
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Focus block', { exact: true })).toBeVisible();

  await panel.getByRole('button', { name: /Plan a focus block/ }).click();
  const plan = page.getByRole('dialog', { name: 'Plan the next block' });
  await expect(plan).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Schedule' })).toBeVisible();
  await plan.getByRole('button', { name: 'Cancel' }).click();
  await expect(plan).toHaveCount(0);

  await panel.getByRole('button', { name: 'Start focus' }).click();
  await page.getByRole('menu', { name: 'Start focus' }).getByRole('menuitem').first().click();
  await expect(page).toHaveURL(/#\/sidecar\?task=/);
  await expect(page.getByRole('timer')).toHaveText(/^\d\d:\d\d$/);
});
