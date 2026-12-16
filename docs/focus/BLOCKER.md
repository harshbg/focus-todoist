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

The icons (`extension/icon-16.png` … `icon-128.png`) are drawn from the app's
`public/icon.svg` by `node scripts/extension-icons.mjs`; run it again when the
app icon changes. The 128px one is 96px of artwork in a 16px transparent
margin, as the store asks.

`e2e/blocker-extension.spec.ts` loads the extension into Chromium and checks
the whole path: the app's message reaches the worker, a blocked site lands on
the reminder page, only the app is offered as the way back, and the block
lifts at its end time on its own.

## Publishing to the Chrome Web Store

The requirements below are from Google's documentation as archived in
GoogleChrome/developer.chrome.com (last updated 2023); check the dashboard's
own wording as you go.

1. **Register** as a Chrome Web Store developer, with the Google account that
   should own the listing (a one-time fee; US$5 when last checked).
2. **Build the zip and the images:**
   ```bash
   npm run build
   node scripts/pack-extension.mjs --store   # dist/deep-work-blocker-store.zip, manifest.json at its root
   node scripts/store-assets.mjs             # dist/store/: 5 screenshots (1280x800), promo tiles 440x280 and 1400x560
   ```
3. In the [developer dashboard](https://chrome.google.com/webstore/devconsole):
   **New item**, upload `dist/deep-work-blocker-store.zip`.
4. **Store listing:**
   - *Description* (below), *Category*: Productivity → Workflow & Planning,
     *Language*: English.
   - *Store icon*: `extension/icon-128.png`. *Screenshots*: the five in
     `dist/store/`, in their numbered order. *Small promo tile*:
     `promo-small-440x280.png` (required); *Marquee*: `promo-marquee-1400x560.png`.
   - *Homepage URL*: `https://todo.harshgupta.com/`. *Support URL*:
     `https://github.com/harshbg/focus-todoist/issues`.
5. **Privacy practices:** the answers below. *Privacy policy URL*:
   `https://github.com/harshbg/focus-todoist/blob/main/docs/focus/BLOCKER-PRIVACY.md`.
6. **Distribution:** *Public*, or *Unlisted* to keep it to people who have the
   link. Then **Submit for review**. The broad host permission (below) usually
   means a longer, manual review.
7. Once it is live, Settings can link to the store page instead of the zip and
   its four steps.

### Description

> Deep Work Blocker keeps distracting sites closed while you focus, and opens
> them again the moment your focus block ends.
>
> It works with Deep Work with Todoist (todo.harshgupta.com), a focus timer for
> your Todoist tasks:
>
> • Choose the sites in the app: Settings → Work & Personal → Block distracting
> sites. A site covers its subdomains: youtube.com also blocks m.youtube.com.
> • Start a focus block on a task. Until it ends, those sites show your task and
> the time left instead.
> • Breaks and pauses lift the block, and it ends on time by itself, even if you
> close the app or your laptop sleeps through it.
>
> Private by design: the extension only listens to the app's own pages in your
> browser. It reads no page content, keeps your sites and the running block on
> your device, and sends nothing anywhere.
>
> For desktop Chrome, Edge, Brave and Arc.

### Privacy practices

- **Single purpose:** Blocks the websites the user chooses while a focus block
  in Deep Work with Todoist is running, and unblocks them when the block ends.
- **declarativeNetRequest:** While a focus block runs, one rule sends page loads
  on the user's chosen sites to the extension's own reminder page. The rule is
  removed when the block ends.
- **storage:** Keeps the running block (its end time, task title and sites) on
  the device, so the block still ends on time after the browser restarts.
- **alarms:** Lifts the block at its end time, even when the app's tab has been
  closed.
- **Host permission (all sites):** The user chooses the sites to block, and they
  can be any site; sending a site's page loads to the reminder page needs access
  to that site. It is also used to reload tabs already open on a blocked site
  when a block starts. The extension never reads or changes what a page shows.
- **Content script** (todo.harshgupta.com and its previews only): receives the
  block's start, end and sites from the app's page.
- **Remote code:** No, I am not using remote code.
- **Data usage:** nothing is collected: no box ticked. All three certifications
  apply (no selling or transfer, no use unrelated to the single purpose, no use
  for creditworthiness or lending).
