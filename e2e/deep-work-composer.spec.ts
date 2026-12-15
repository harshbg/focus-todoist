import type { Page } from '@playwright/test';
import { go, row, rows } from './demo';
import { expect, test } from './deep-work';

/* The add-task window as this fork changed it: planning in a labelled panel,
   priority as four buttons, one-click times for the task and each subtask,
   and Work mode carried down to subtasks. */

async function openComposer(page: Page) {
  await page.keyboard.press('q');
  const box = page.locator('.composerbox');
  await expect(box).toBeVisible();
  return box;
}

test('planning sits in a labelled panel, and priority is four buttons', async ({ focusDemo: page }) => {
  await go(page, '#/inbox');
  const box = await openComposer(page);
  const panel = box.locator('.cx-panel');
  for (const label of ['Start date', 'Deadline', 'Priority', 'Tags', 'Duration', 'Calendar', 'Project']) {
    await expect(panel.locator('.proplabel', { hasText: label }).first()).toBeVisible();
  }
  const priority = panel.getByRole('radiogroup', { name: 'Priority' });
  await expect(priority.getByRole('radio')).toHaveCount(4);
  await expect(priority.getByRole('radio', { name: 'P4' })).toHaveAttribute('aria-checked', 'true');
  await priority.getByRole('radio', { name: 'P2' }).click();
  await expect(priority.getByRole('radio', { name: 'P2' })).toHaveAttribute('aria-checked', 'true');
  // The arrow keys move along the four, as in the task panel.
  await page.keyboard.press('ArrowRight');
  await expect(priority.getByRole('radio', { name: 'P3' })).toHaveAttribute('aria-checked', 'true');
  // The panel sits beside the task, not under it.
  const name = await box.locator('.namefield').first().boundingBox();
  const side = await panel.boundingBox();
  expect(side!.x).toBeGreaterThan(name!.x + name!.width - 1);
});

test('a time is one click, subtasks get their own, and a task without one takes their total', async ({ focusDemo: page }) => {
  await go(page, '#/inbox');
  const box = await openComposer(page);
  await box.locator('.composer-name').fill('Write the year-end review');

  const chip = box.locator('.cx-panel [aria-haspopup="menu"].chipface');
  await chip.click();
  const menu = page.getByRole('menu', { name: 'Time' });
  await expect(menu.locator('.chip')).toHaveText(['15 min', '30 min', '1 h', '1 h 30', '2 h']);
  await menu.getByText('1 h 30', { exact: true }).click();
  await expect(chip).toContainText('1 h 30');

  // Each subtask line has its own clock, which writes the time into the line.
  const adding = box.locator('.composer-sub.adding');
  await adding.locator('input').fill('Gather the numbers');
  await adding.getByRole('button', { name: 'Time for this subtask' }).click();
  await page.getByRole('menu', { name: 'Time for this subtask' }).getByText('30 min', { exact: true }).click();
  await expect(adding.locator('input')).toHaveValue('Gather the numbers (30m)');
  await adding.locator('input').press('Enter');
  await adding.locator('input').fill('Draft the summary (1h)');
  await adding.locator('input').press('Enter');

  // Over two hours: a nudge to split it, never a refusal.
  await chip.click();
  await page.getByRole('menu', { name: 'Time' }).getByRole('menuitem', { name: 'Custom…' }).click();
  const custom = page.locator('.tc-menu .estinput');
  await expect(custom).toBeFocused();
  await custom.fill('2h30');
  await custom.press('Enter');
  await expect(chip).toContainText('2 h 30');
  await expect(box.locator('.tc-nudge')).toContainText('Over 2 h');
  await box.locator('.tc-nudge').getByRole('button', { name: 'Add a subtask' }).click();
  await expect(adding.locator('input')).toBeFocused();

  // No time of its own: the task shows, and is saved with, its subtasks' total.
  await chip.click();
  await page.getByRole('menu', { name: 'Time' }).getByRole('menuitem', { name: 'No time' }).click();
  await expect(chip).toContainText('1 h 30');
  await expect(chip).toContainText('subtasks');
  await expect(box.locator('.tc-nudge')).toHaveCount(0);

  await box.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(box).toHaveCount(0);
  const saved = row(page, 'Write the year-end review');
  await expect(saved).toContainText('1 h 30');
  await expect(row(page, 'Gather the numbers')).toContainText('30 min');
  await expect(row(page, 'Draft the summary')).toContainText('1 h');
});

test('on a phone the panel is the usual row of chips, with priority as one chip', async ({ focusDemo: page }) => {
  await page.setViewportSize({ width: 400, height: 860 });
  await go(page, '#/inbox');
  await page.getByRole('button', { name: 'Add task' }).last().click();
  const box = page.locator('.composerbox');
  await expect(box).toBeVisible();
  await expect(box.locator('.cx-panel .proplabel').first()).toBeHidden();
  await expect(box.getByRole('radiogroup', { name: 'Priority' })).toHaveCount(0);
  await expect(box.locator('.cx-panel .chipface').first()).toBeVisible();

  // The time menu stays inside the screen, however near the edge its chip sits.
  await box.locator('.cx-panel button.chipface[aria-haspopup="menu"]').filter({ has: page.locator('.fselect-value') }).first().click();
  const menu = await page.locator('.tc-menu').boundingBox();
  expect(menu!.x).toBeGreaterThanOrEqual(0);
  expect(menu!.x + menu!.width).toBeLessThanOrEqual(400);
  expect(menu!.y + menu!.height).toBeLessThanOrEqual(860);
});

test('on a phone, the calendar choices open whole and inside the screen', async ({ focusDemo: page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await go(page, '#/inbox');
  await page.getByRole('button', { name: 'Add task' }).last().click();
  const box = page.locator('.composerbox');
  // A time of day lets a block go to a calendar.
  await box.locator('.composer-name').fill('Call the bank today at 3pm');
  const chip = box.getByRole('button', { name: '+ Calendar' });
  await expect(chip).toBeEnabled();
  await chip.click();
  const choices = page.getByRole('dialog', { name: 'Add to calendar' });
  for (const name of ['Google Calendar', 'Outlook.com', 'Outlook (work or school)']) {
    await expect(choices.getByRole('checkbox', { name })).toBeInViewport({ ratio: 1 });
  }
  const area = (await choices.boundingBox())!;
  expect(area.x + area.width).toBeLessThanOrEqual(390);
  expect(area.y + area.height).toBeLessThanOrEqual(664);
  await choices.getByRole('checkbox', { name: 'Google Calendar' }).check();
  await expect(box.locator('.fx-calchip')).toHaveText('Google');
});

test('in Work mode, subtasks of a task added to the Inbox are Work too', async ({ workDemo: page }) => {
  await go(page, '#/inbox');
  const box = await openComposer(page);
  await box.locator('.composer-name').fill('Prepare the board deck');
  const adding = box.locator('.composer-sub.adding input');
  await adding.fill('Draft the outline');
  await adding.press('Enter');
  await adding.fill('Collect the numbers');
  await box.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(box).toHaveCount(0);

  for (const title of ['Prepare the board deck', 'Draft the outline', 'Collect the numbers']) {
    await expect(row(page, title)).toBeVisible();
    await expect(row(page, title).locator('.tag', { hasText: 'work' })).toBeVisible();
  }
  // And they stay out of Personal.
  await page.getByRole('button', { name: 'Personal', exact: true }).first().click();
  await expect(rows(page).filter({ hasText: 'Draft the outline' })).toHaveCount(0);
});
