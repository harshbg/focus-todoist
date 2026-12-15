import { go } from './demo';
import { expect, minutesPass, test } from './deep-work';

/* The Focus page (src/focus/views/FocusView.tsx): the one control under the
   scene, the log and the day's numbers. */

const page$ = (page: import('@playwright/test').Page) => ({
  bar: page.locator('.fv-bar'),
  time: page.locator('.fv-time'),
  start: page.locator('.fv-bar--idle button[type="submit"]'),
  recent: page.locator('.fv-log-row'),
});

/** Picks the first task the field offers, and returns its title. */
async function pickFirstTask(page: import('@playwright/test').Page): Promise<string> {
  await page.locator('.fv-pick input').click();
  const first = page.locator('.fv-pick .fx-suggest li button').first();
  const title = (await first.locator('.fx-suggest-title').innerText()).trim();
  await first.click();
  await expect(page.locator('.fv-pick input')).toHaveValue(new RegExp(title.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  return title;
}

test('a block started on the Focus page can be saved part-way, and is logged with what it took', async ({ focusDemo: page }) => {
  await go(page, '#/focus');
  const { bar, time, start, recent } = page$(page);
  await expect(page.locator('.ptitle')).toHaveText('Focus');
  await expect(page.locator('.metrics')).toContainText('of 1 h today');
  const before = await recent.count();

  const title = await pickFirstTask(page);
  await bar.getByRole('button', { name: '30 min', exact: true }).click();
  await start.click();

  // Running: the clock, Pause, and the two ways to end early.
  await expect(time).toHaveText('30:00');
  await expect(bar.getByRole('button', { name: 'Pause' })).toBeVisible();
  const save = bar.getByRole('button', { name: /^Save( \d+ min)? & end$/ });
  await expect(save).toBeDisabled();
  await expect(bar.getByRole('button', { name: 'Discard' })).toBeEnabled();

  await minutesPass(page, 12);
  await expect(time).toHaveText('18:00');
  await expect(save).toHaveText('Save 12 min & end');
  await save.click();

  // Done: what was logged, a rating, and the way on.
  await expect(bar).toContainText('Block logged · 12 min');
  await expect(bar).toContainText(title.slice(0, 20));
  await expect(bar.getByLabel('Focus quality')).toBeVisible();
  await expect(recent).toHaveCount(before + 1);
  await expect(recent.first()).toContainText(title.slice(0, 20));
  await expect(recent.first()).toContainText('12 min');
  await expect(page.locator('.metrics')).toContainText('12 min of 1 h today');
  await expect(page.locator('.metrics')).toContainText('1 block');

  // A star sticks to the block, here and in the log.
  await bar.getByRole('button', { name: '4 stars' }).click();
  await expect(bar.getByRole('button', { name: '4 stars' })).toHaveAttribute('aria-pressed', 'true');
  await expect(recent.first().getByRole('button', { name: '4 stars' })).toHaveAttribute('aria-pressed', 'true');
});

test('Discard asks first, and then nothing is logged', async ({ focusDemo: page }) => {
  await go(page, '#/focus');
  const { bar, time, start, recent } = page$(page);
  const before = await recent.count();
  await pickFirstTask(page);
  await start.click();
  await minutesPass(page, 8);

  await bar.getByRole('button', { name: 'Discard' }).click();
  const dialog = page.getByRole('dialog', { name: 'Discard this block?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Discard' }).click();

  await expect(time).toHaveCount(0);
  await expect(page.locator('.fv-bar--idle')).toBeVisible();
  await expect(recent).toHaveCount(before);
  await expect(page.locator('.metrics')).toContainText('0 min of 1 h today');
});

test('a paused block holds its time, and a break only ends', async ({ focusDemo: page }) => {
  await go(page, '#/focus');
  const { bar, time, start } = page$(page);
  await pickFirstTask(page);
  await start.click();
  await minutesPass(page, 5);
  await bar.getByRole('button', { name: 'Pause' }).click();
  await minutesPass(page, 10);
  await expect(time).toHaveText('25:00');
  // Paused minutes are not worked minutes.
  await expect(bar.getByRole('button', { name: 'Save 5 min & end' })).toBeEnabled();
  await bar.getByRole('button', { name: 'Resume' }).click();
  await minutesPass(page, 1);
  await expect(time).toHaveText('24:00');
  await bar.getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('dialog', { name: 'Discard this block?' }).getByRole('button', { name: 'Discard' }).click();

  // A break: nothing to save, so it only ends.
  await bar.getByRole('button', { name: 'Take 5 min' }).click();
  await expect(time).toHaveText('05:00');
  await expect(bar.getByRole('button', { name: /Save/ })).toHaveCount(0);
  await bar.getByRole('button', { name: 'End break' }).click();
  await expect(page.locator('.fv-bar--idle')).toBeVisible();
});

test('while a block runs, the brick being laid blinks with no animation running in the scene', async ({ focusDemo: page }) => {
  await go(page, '#/focus');
  await pickFirstTask(page);
  await page$(page).start.click();
  await minutesPass(page, 1);

  // Every brick being laid blinks, all together, twice a second.
  const lit = () => page.locator('.px-filling').evaluateAll((all) => all.map((el) => el.classList.contains('is-lit')));
  const now = await lit();
  expect(now.length).toBeGreaterThan(0);
  expect(new Set(now).size).toBe(1);
  await page.clock.runFor(500);
  await expect.poll(lit).toEqual(now.map((on) => !on));

  // A CSS animation in the scene is restyled on every frame for as long as the block runs.
  const running = await page.locator('.fv-scene').evaluate((scene) => scene.getAnimations({ subtree: true }).length);
  expect(running).toBe(0);
});

test('a block that runs to its end is logged at its full length and offers the same length again', async ({ focusDemo: page }) => {
  await go(page, '#/focus');
  const { bar, start } = page$(page);
  await pickFirstTask(page);
  await bar.getByRole('button', { name: '30 min', exact: true }).click();
  await start.click();
  await minutesPass(page, 31);
  await expect(bar).toContainText('Block logged · 30 min');
  // The first choice to continue is the length just done.
  await expect(bar.locator('.fv-ctl .btn.primary').first()).toHaveText('30 min');
  await expect(page.locator('.metrics')).toContainText('30 min of 1 h today');
});

test('Log past focus adds a block to Recent through the app\'s own dialog', async ({ focusDemo: page }) => {
  await go(page, '#/focus');
  const { recent } = page$(page);
  await page.getByRole('button', { name: 'Log past focus' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log past focus' });
  await dialog.locator('.fx-field input').fill('Sketch the onboarding flow');
  await dialog.getByLabel('Minutes').fill('45');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(recent.first()).toContainText('Sketch the onboarding flow');
  await expect(recent.first()).toContainText('45 min');
});

test('Log past focus takes a block that has started, of a day at most', async ({ focusDemo: page }) => {
  // The fake clock reads 21 October 2026, 09:00.
  await go(page, '#/focus');
  await page.getByRole('button', { name: 'Log past focus' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log past focus' });
  await dialog.locator('.fx-field input').fill('Review the contract');
  const save = dialog.getByRole('button', { name: 'Save' });
  await expect(save).toBeEnabled();

  await dialog.getByLabel('Date').fill('2026-10-22');
  await expect(save).toBeDisabled();
  await dialog.getByLabel('Date').fill('2026-10-21');
  await dialog.getByLabel('Start time').fill('10:30');
  await expect(save).toBeDisabled();
  await dialog.getByLabel('Start time').fill('08:00');
  await expect(save).toBeEnabled();

  await dialog.getByLabel('Minutes').fill('1441');
  await expect(save).toBeDisabled();
  await dialog.getByLabel('Minutes').fill('90');
  await save.click();
  await expect(page.locator('.fv-log-row').first()).toContainText('Review the contract');
});

test('the Progress page opens', async ({ focusDemo: page }) => {
  await go(page, '#/progress');
  await expect(page.locator('.screen.active')).toContainText(/Progress/);
});
