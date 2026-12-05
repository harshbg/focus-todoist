import { describe, expect, it } from 'vitest';
import { blockerState } from './blocklist';
import { isBlocking, onSite, rulesFor } from '../../../extension/rules.js';

const now = 1_800_000_000_000;
const block = { mode: 'focus' as const, title: 'Write the review', pausedAt: null };
const app = 'https://todo.harshgupta.com/';

describe('what the app tells the extension', () => {
  it('blocks during a running focus block, until its planned end', () => {
    expect(blockerState(block, 25 * 60_000, ['youtube.com'], now, app)).toEqual({
      blocking: true, until: now + 25 * 60_000, title: 'Write the review', sites: ['youtube.com'], appUrl: app,
    });
  });

  it('lifts it for a break, a pause, no block, or an empty list', () => {
    expect(blockerState({ ...block, mode: 'unwind' }, 300_000, ['x.com'], now, app).blocking).toBe(false);
    expect(blockerState({ ...block, pausedAt: now - 1000 }, 300_000, ['x.com'], now, app).blocking).toBe(false);
    expect(blockerState(null, 0, ['x.com'], now, app)).toMatchObject({ blocking: false, until: null, sites: [] });
    expect(blockerState(block, 300_000, [], now, app).blocking).toBe(false);
    expect(blockerState(block, 0, ['x.com'], now, app).blocking).toBe(false);
  });
});

describe('the extension\'s rules', () => {
  const state = blockerState(block, 600_000, ['youtube.com', 'x.com'], now, app);
  const page = 'chrome-extension://abc/blocked.html';

  it('redirects page loads on the chosen sites to the blocked page, with the way back', () => {
    const [rule] = rulesFor(state, now, page);
    expect(rule.condition).toEqual({ regexFilter: '^https?://.*', requestDomains: ['youtube.com', 'x.com'], resourceTypes: ['main_frame'] });
    const target = new URL(rule.action.redirect.regexSubstitution.replace('\\0', 'https://www.youtube.com/watch?v=1&t=2'));
    expect(target.searchParams.get('until')).toBe(String(now + 600_000));
    expect(target.searchParams.get('title')).toBe('Write the review');
    expect(target.searchParams.get('app')).toBe(app);
    expect(target.search.slice(target.search.indexOf('&from=') + 6)).toBe('https://www.youtube.com/watch?v=1&t=2');
  });

  it('makes no rule once the block is over, paused, or empty', () => {
    expect(rulesFor(state, now + 600_000, page)).toEqual([]);
    expect(rulesFor(blockerState(null, 0, [], now, app), now, page)).toEqual([]);
    expect(rulesFor(null, now, page)).toEqual([]);
    expect(isBlocking(state, now + 599_999)).toBe(true);
  });

  it('knows a tab on a blocked site, subdomains included', () => {
    expect(onSite('https://m.youtube.com/', ['youtube.com'])).toBe(true);
    expect(onSite('https://notyoutube.com/', ['youtube.com'])).toBe(false);
    expect(onSite('chrome://extensions', ['youtube.com'])).toBe(false);
  });
});
