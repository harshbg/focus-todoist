/*
 * Runs on the Deep Work app's own pages only. It passes the app's messages to
 * the extension's worker and tells the app the extension is here; it reads
 * nothing else on the page.
 */
(() => {
  const version = chrome.runtime.getManifest().version;
  const tell = (extra) => window.postMessage({ source: 'deep-work-blocker', type: 'status', version, ...extra }, window.location.origin);
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || data.source !== 'deep-work-app') return;
    chrome.runtime.sendMessage(data).then((answer) => tell({ blocking: Boolean(answer && answer.blocking) })).catch(() => tell({ blocking: false }));
  });
  tell({ blocking: null });
})();
