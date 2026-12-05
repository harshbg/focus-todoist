import { isBlocking, onSite, rulesFor } from './rules.js';

/*
 * Deep Work Blocker: the app's tab tells this worker (through content.js)
 * when a focus block starts, pauses or ends, and which sites to block. The
 * block always has an end time, so it lifts on its own even if the app tab is
 * closed or the computer sleeps through the end.
 */

const BLOCKED_PAGE = chrome.runtime.getURL('blocked.html');

async function apply(state) {
  const now = Date.now();
  const active = isBlocking(state, now);
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((rule) => rule.id),
    addRules: rulesFor(state, now, BLOCKED_PAGE),
  });
  await chrome.storage.local.set({ state: active ? state : null });
  await chrome.alarms.clear('end');
  if (!active) return;
  chrome.alarms.create('end', { when: state.until });
  // Tabs already open on a blocked site are sent to the blocked page too.
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id !== undefined && tab.url && onSite(tab.url, state.sites)) void chrome.tabs.reload(tab.id);
  }
}

/** A stored block that ended while the browser was closed or asleep is lifted. */
async function settle() {
  const { state } = await chrome.storage.local.get('state');
  if (!isBlocking(state, Date.now())) await apply(null);
}

chrome.runtime.onInstalled.addListener(() => void settle());
chrome.runtime.onStartup.addListener(() => void settle());
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === 'end') void apply(null); });

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (!message || message.source !== 'deep-work-app') return false;
  (async () => {
    if (message.type === 'blocker') await apply(message.state);
    else await settle();
    const { state } = await chrome.storage.local.get('state');
    reply({ version: chrome.runtime.getManifest().version, blocking: isBlocking(state, Date.now()) });
  })();
  return true;
});
