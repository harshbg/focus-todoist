# Deep Work Blocker: privacy policy

*Last updated: 15 December 2026*

Deep Work Blocker is a browser extension that blocks the websites you choose
while a focus block runs in Deep Work with Todoist (https://todo.harshgupta.com).

## What it handles, and where it stays

- **The sites you chose to block**, the **title of the task** you are focusing
  on and **when the block ends**. The app's page in your browser hands these to
  the extension when a block starts. The extension keeps them in your browser's
  extension storage, on your device, until the block ends.
- **The address of a page you tried to open on a blocked site.** It is put in
  the address of the extension's own reminder page, so that page can show the
  site's name and offer the page again once the block is over. It is not stored.
- **The addresses of your open tabs**, checked on your device when a block
  starts, so that tabs already open on a blocked site show the reminder too.
  They are not stored or recorded.

The extension does not read or change the content of any web page, and it
sends nothing to anyone: no analytics, no tracking, no servers of its own.
Nothing it handles is sold, shared or used for any other purpose.

## Permissions

- *declarativeNetRequest*: to send page loads on your blocked sites to the
  reminder page while a block runs.
- *storage*: to keep the running block on your device.
- *alarms*: to end the block on time, even if the app's tab was closed.
- *Access to all sites*: because the sites to block are yours to choose and
  can be any site.

## Questions

Open an issue at https://github.com/harshbg/focus-todoist/issues.
