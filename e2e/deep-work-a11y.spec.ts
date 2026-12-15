import type { Locator, Page } from '@playwright/test';
import { go } from './demo';
import { expect, minutesPass, test } from './deep-work';

/* Contrast and target sizes on Deep Work's own pages, where an audit found
   them short (WCAG 2.2 AA: 4.5:1 for small text, 24px targets). */

/** The contrast of an element's text against the first opaque background behind it. */
async function contrast(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const parse = (value: string) => {
      const parts = value.match(/rgba?\(([^)]+)\)/)?.[1].split(/[\s,/]+/).filter(Boolean).map(Number) ?? [0, 0, 0, 0];
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    let background = { r: 255, g: 255, b: 255, a: 1 };
    for (let node: Element | null = element; node; node = node.parentElement) {
      const color = parse(getComputedStyle(node).backgroundColor);
      if (color.a >= 1) { background = color; break; }
    }
    const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const channel = (value: number) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const [light, dark] = [luminance(parse(getComputedStyle(element).color)), luminance(background)].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
  });
}

async function logABlock(page: Page): Promise<void> {
  await go(page, '#/focus');
  await page.locator('.fv-pick input').click();
  await page.locator('.fv-pick .fx-suggest li button').first().click();
  await page.locator('.fv-bar--idle button[type="submit"]').click();
  await minutesPass(page, 12);
  await page.getByRole('button', { name: 'Save 12 min & end' }).click();
  await expect(page.locator('.fv-bar').getByLabel('Focus quality')).toBeVisible();
}

async function logASidecarBlock(page: Page): Promise<void> {
  await page.evaluate(() => { window.location.hash = '#/sidecar'; });
  await page.getByRole('button', { name: 'Pick a task below' }).click();
  await page.locator('.fx-sc-pick .fx-suggest li button').first().click();
  await page.locator('.fx-sc-card .fx-sc-btn--go').first().click();
  await minutesPass(page, 12);
  await page.keyboard.press('Escape');
  await expect(page.locator('.fx-sc-card--done')).toBeVisible();
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });

    test('a logged block: stars big enough to tap, and its kicker readable', async ({ focusDemo: page }) => {
      await logABlock(page);
      for (const star of await page.locator('.fv-bar').getByLabel('Focus quality').getByRole('button').all()) {
        const box = await star.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(24);
        expect(box!.height).toBeGreaterThanOrEqual(24);
      }
      expect(await contrast(page.locator('.fv-kicker--ok'))).toBeGreaterThanOrEqual(4.5);
    });

    test('Progress: the eyebrows read on the page, and its notes are not landmarks', async ({ focusDemo: page }) => {
      // Two blocks: the first-session trophy is then past its goal of one.
      await go(page, '#/focus');
      for (const title of ['Plan the week', 'Read the brief']) {
        await page.getByRole('button', { name: 'Log past focus' }).click();
        const dialog = page.getByRole('dialog', { name: 'Log past focus' });
        await dialog.locator('.fx-field input').fill(title);
        await dialog.getByLabel('Start time').fill('08:00');
        await dialog.getByRole('button', { name: 'Save' }).click();
        await expect(dialog).toHaveCount(0);
      }
      await go(page, '#/progress');
      const eyebrows = page.locator('.screen.active .fx-section-head .fx-eyebrow');
      await expect(eyebrows.first()).toBeVisible();
      for (const eyebrow of await eyebrows.all()) expect(await contrast(eyebrow)).toBeGreaterThanOrEqual(4.5);
      await expect(page.locator('.screen.active section aside')).toHaveCount(0);
      // A trophy past its goal reads as full, never above its maximum.
      for (const bar of await page.locator('.screen.active [role="progressbar"]').all()) {
        expect(Number(await bar.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(Number(await bar.getAttribute('aria-valuemax')));
      }
    });

    test('Settings: each Work checkbox names its project', async ({ focusDemo: page }) => {
      await go(page, '#/settings');
      const boxes = page.locator('#modes .mode-project-check input[type="checkbox"]');
      await expect(boxes.first()).toBeAttached();
      const names = await boxes.evaluateAll((all) => all.map((box) => box.getAttribute('aria-label') ?? ''));
      expect(names.every((name) => /: Work$/.test(name) && name.length > ': Work'.length)).toBe(true);
      expect(new Set(names).size).toBe(names.length);
    });

    test('the sidecar after a block: its labels read on the card', async ({ focusDemo: page }) => {
      await logASidecarBlock(page);
      for (const label of [page.locator('.fx-sc-eyebrow'), page.locator('.fx-sc-card--done .fx-sc-kicker').first(), page.locator('.fx-sc-card--done .fx-sc-type').first()]) {
        expect(await contrast(label)).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
}
