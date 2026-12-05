/**
 * The blocking rules, kept apart from the service worker so they can be
 * tested. One redirect rule covers every chosen site and its subdomains, for
 * page loads only (a site's images or scripts on other pages are left alone).
 */

export const RULE_ID = 1;

/** Whether `state` asks for blocking right now. */
export function isBlocking(state, now) {
  return Boolean(state && state.blocking && Array.isArray(state.sites) && state.sites.length > 0
    && typeof state.until === 'number' && state.until > now);
}

/**
 * The declarativeNetRequest rules for `state`, or none. `blockedUrl` is the
 * extension's own blocked page; the address that was asked for is added to its
 * end, so the page can offer it again once the block is over.
 */
export function rulesFor(state, now, blockedUrl) {
  if (!isBlocking(state, now)) return [];
  const query = new URLSearchParams({ until: String(state.until), title: state.title || '', app: state.appUrl || '' });
  return [{
    id: RULE_ID,
    priority: 1,
    action: { type: 'redirect', redirect: { regexSubstitution: `${blockedUrl}?${query}&from=\\0` } },
    condition: { regexFilter: '^https?://.*', requestDomains: [...state.sites], resourceTypes: ['main_frame'] },
  }];
}

/** Whether a tab at `url` is on one of `sites` (the site itself or a subdomain). */
export function onSite(url, sites) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return false; }
  return sites.some((site) => host === site || host.endsWith(`.${site}`));
}
