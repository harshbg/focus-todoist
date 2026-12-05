/* What the toolbar button shows: whether a block runs, until when, and what is blocked. */
chrome.storage.local.get('state').then(({ state }) => {
  const running = state && state.blocking && state.until > Date.now();
  if (!running) return;
  const end = new Date(state.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  document.getElementById('status').textContent = `Blocking until ${end}${state.title ? ` · ${state.title}` : ''}`;
  const list = document.getElementById('sites');
  for (const site of state.sites) {
    const item = document.createElement('li');
    item.textContent = site;
    list.append(item);
  }
});
