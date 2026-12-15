import { test as base, expect, type Page } from '@playwright/test';
import { rows } from './demo';

/**
 * Deep Work's own journeys (docs/focus/). The upstream suite covers the app
 * it forked; these cover what this fork adds, so a weekly upstream merge
 * cannot quietly break it.
 *
 * `focusDemo` is the demo with a clock the test drives: blocks run in minutes
 * of fake time rather than real ones. Any console error fails the journey, as
 * in `demo.ts`.
 */
export const test = base.extend<{ focusDemo: Page; workDemo: Page }>({
  focusDemo: async ({ page }, use) => {
    await page.clock.install({ time: new Date('2026-10-21T09:00:00') });
    const errors = await openDemo(page, 'personal');
    await use(page);
    expect(errors, 'errors in the console').toEqual([]);
  },
  /* The demo in Work mode, with its Work projects. */
  workDemo: async ({ page }, use) => {
    const errors = await openDemo(page, 'work');
    await use(page);
    expect(errors, 'errors in the console').toEqual([]);
  },
});

export { expect };

async function openDemo(page: Page, mode: 'personal' | 'work'): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((chosen) => {
    localStorage.setItem('skipSetup', '1');
    localStorage.setItem('tde.mode', chosen);
    if (chosen === 'personal') localStorage.setItem('tde.demoWork', 'off');
    localStorage.setItem('e2eLegacyDemo', '1');
  }, mode);
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore with demo data' }).click();
  await expect(rows(page).first()).toBeVisible();
  return errors;
}

/**
 * Moves the fake clock on in one jump, as a laptop waking from sleep does:
 * each timer that came due fires once. The app works its times out from
 * timestamps, so a jump must show the same as every second ticking by, and
 * it keeps a block of an hour from replaying thousands of timer callbacks.
 */
export async function minutesPass(page: Page, minutes: number): Promise<void> {
  await page.clock.fastForward(minutes * 60_000);
}
