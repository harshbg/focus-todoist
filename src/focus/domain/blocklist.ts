/**
 * The sites blocked during a focus block (docs/focus/BLOCKER.md). The list is
 * kept as bare domains: `youtube.com` blocks youtube.com and every subdomain
 * of it (www., m., music.), which is how the extension's rules match.
 */

/** The longest list kept: more than enough, and it keeps the settings comment small. */
export const MAX_BLOCKED_SITES = 100;

/** Suggestions offered when the list is empty. */
export const SUGGESTED_SITES = ['youtube.com', 'x.com', 'reddit.com', 'instagram.com', 'facebook.com', 'news.ycombinator.com'] as const;

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/**
 * What someone typed or pasted, as a bare domain: `https://www.YouTube.com/watch?v=1`
 * becomes `youtube.com`. Null for anything that is not a domain with a dot.
 */
export function normalizeSite(input: string): string | null {
  let text = input.trim().toLowerCase();
  if (!text) return null;
  text = text.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^\*\./, '');
  text = text.split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '');
  text = text.replace(/^www\./, '');
  const labels = text.split('.');
  if (labels.length < 2 || !labels.every((label) => LABEL.test(label))) return null;
  if (/^\d+$/.test(labels[labels.length - 1])) return null;
  return text;
}

/** A list typed as text (commas, spaces or lines between sites), cleaned, without repeats. */
export function parseSites(text: string): string[] {
  return mergeSites([], text.split(/[\s,;]+/));
}

/** `current` with `added` put after it, each normalised and kept once, at most MAX_BLOCKED_SITES. */
export function mergeSites(current: readonly string[], added: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of [...current, ...added]) {
    const site = normalizeSite(raw);
    if (site && !out.includes(site)) out.push(site);
    if (out.length >= MAX_BLOCKED_SITES) break;
  }
  return out;
}

/** The stored list as read back from the settings comment: only clean domains survive. */
export function readSites(value: unknown): string[] {
  return Array.isArray(value) ? mergeSites([], value.filter((site): site is string => typeof site === 'string')) : [];
}

/** What the app tells the extension (extension/rules.js reads the same shape). */
export interface BlockerState {
  blocking: boolean;
  /** When the block ends, epoch ms; the extension lifts the block then on its own. */
  until: number | null;
  title: string;
  sites: string[];
  /** Where "Back to your task" goes. */
  appUrl: string;
}

/**
 * The blocker's state for this moment: on while a focus block runs (not a
 * break, not while paused) and there are sites to block, until the block's
 * planned end.
 */
export function blockerState(
  active: { mode: 'focus' | 'unwind'; title: string; pausedAt: number | null } | null,
  remainingMs: number,
  sites: readonly string[],
  now: number,
  appUrl: string,
): BlockerState {
  const blocking = Boolean(active && active.mode === 'focus' && active.pausedAt === null && remainingMs > 0 && sites.length > 0);
  return {
    blocking,
    until: blocking ? now + remainingMs : null,
    title: blocking && active ? active.title : '',
    sites: blocking ? [...sites] : [],
    appUrl,
  };
}
