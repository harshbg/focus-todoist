/* The page a blocked site shows: the task, the time left, and the way back. */
const params = new URLSearchParams(location.search);
const until = Number(params.get('until')) || 0;
const title = params.get('title') || '';
const app = params.get('app') || '';
// The address asked for comes last and may hold its own "&", so it is read whole.
const marker = location.search.indexOf('&from=');
const from = marker >= 0 ? location.search.slice(marker + 6) : '';

const $ = (id) => document.getElementById(id);
if (title) $('title').textContent = title;
// "Back to your task" only ever leads to the app itself (its own site or a preview of it).
const APP_HOST = /^(todo\.harshgupta\.com|([a-z0-9-]+\.)?focus-todoist\.pages\.dev)$/;
try {
  const url = new URL(app);
  if (url.protocol === 'https:' && APP_HOST.test(url.hostname)) $('back').href = `${url.origin}${url.pathname}#/sidecar`;
} catch { /* The default link to the app stays. */ }
if (/^https?:\/\//.test(from)) {
  try { $('site').textContent = new URL(from).hostname.replace(/^www\./, ''); } catch { /* left blank */ }
}

const clock = (ms) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${String(m).padStart(2, '0')}:${s}`;
};

function tick() {
  const left = until - Date.now();
  if (left > 0) { $('clock').textContent = clock(left); return; }
  $('kicker').textContent = 'Block finished';
  $('clock').textContent = '00:00';
  $('note').textContent = 'Nice work. The site is open again.';
  if (/^https?:\/\//.test(from)) { $('again').href = from; $('again').hidden = false; }
  clearInterval(timer);
}
const timer = setInterval(tick, 1000);
tick();
