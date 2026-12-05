# Deep Work Blocker

A small browser extension (`extension/`) that blocks chosen sites while a
focus block runs. A web page cannot block other sites, so the app only says
what to block; the extension does it.

## How it fits together

- **The list** lives in the focus settings (`blockedSites`, bare domains,
  `src/focus/domain/blocklist.ts`), so it syncs between devices with the
  other settings. Edited in Settings → Work & Personal → Block distracting
  sites (`src/focus/views/BlockerSettings.tsx`).
- **The app → extension.** `src/focus/blocker.ts` posts a window message,
  `{ source: 'deep-work-app', type: 'blocker', state }`, whenever the state
  changes: a focus block starts, pauses, resumes or ends, or the list changes.
  `state` is `blockerState()`: blocking only during a running focus block (not
  a break, not paused), with the block's end time. The demo never blocks.
- **The extension.** `content.js` runs on the app's pages only and passes the
  message to `background.js`, which sets one declarativeNetRequest redirect
  rule (`rules.js`) for page loads on those sites and their subdomains, and an
  alarm at the end time. The rule lifts at the end time by itself, so a closed
  app tab or a sleeping laptop never leaves a site blocked. Tabs already open
  on a blocked site are reloaded into the blocked page.
- **The blocked page** (`blocked.html`) shows the task, the time left, "Back to
  your task", and once the block is over, the site that was asked for.

## Shipping it

`npm run build` packs `extension/` into `dist/deep-work-blocker.zip`
(`scripts/pack-extension.mjs`), served next to the app. Settings links to it,
with the install steps: unzip, chrome://extensions, Developer mode, Load
unpacked. Raise `version` in `extension/manifest.json` when it changes.
Publishing to the Chrome Web Store later needs only that folder.
