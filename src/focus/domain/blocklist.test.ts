import { describe, expect, it } from 'vitest';
import { MAX_BLOCKED_SITES, mergeSites, normalizeSite, parseSites, readSites } from './blocklist';

describe('the list of blocked sites', () => {
  it('keeps a bare domain from whatever was typed or pasted', () => {
    expect(normalizeSite('youtube.com')).toBe('youtube.com');
    expect(normalizeSite('  https://www.YouTube.com/watch?v=1 ')).toBe('youtube.com');
    expect(normalizeSite('http://news.ycombinator.com:443/item')).toBe('news.ycombinator.com');
    expect(normalizeSite('*.reddit.com')).toBe('reddit.com');
    expect(normalizeSite('x.com.')).toBe('x.com');
  });

  it('refuses what is not a domain', () => {
    for (const bad of ['', 'youtube', 'not a site', '192.168.0.1', '-bad.com', 'a..com', 'javascript:alert(1)']) {
      expect(normalizeSite(bad), bad).toBeNull();
    }
  });

  it('reads a typed list once each, in order', () => {
    expect(parseSites('youtube.com, www.youtube.com\nx.com reddit.com;nope')).toEqual(['youtube.com', 'x.com', 'reddit.com']);
    expect(mergeSites(['x.com'], ['https://x.com/home', 'reddit.com'])).toEqual(['x.com', 'reddit.com']);
  });

  it('keeps only clean domains from the settings comment, and at most the limit', () => {
    expect(readSites(['YouTube.com', 3, null, 'bad'])).toEqual(['youtube.com']);
    expect(readSites('youtube.com')).toEqual([]);
    expect(readSites(Array.from({ length: 150 }, (_, i) => `site${i}.com`))).toHaveLength(MAX_BLOCKED_SITES);
  });
});
