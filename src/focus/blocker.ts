import { useSyncExternalStore } from 'react';
import { useStore } from '@/store/store';
import { blockerState } from './domain/blocklist';
import { remainingMs } from './domain/timer';
import { useFocusStore } from './store';

/**
 * The bridge to the Deep Work Blocker extension (docs/focus/BLOCKER.md). The
 * extension's content script, which runs on this app's pages only, answers on
 * window messages; nothing goes over the network. The app says what to block
 * whenever that changes, and only then; the extension lifts the block at its
 * end time by itself, so a closed tab never leaves a site blocked.
 */

export interface BlockerPresence {
  version: string;
  /** Whether the extension is blocking now, as it last said; null before it says. */
  blocking: boolean | null;
}

let presence: BlockerPresence | null = null;
const listeners = new Set<() => void>();
let lastSent = '';

function post(message: object): void {
  window.postMessage({ source: 'deep-work-app', ...message }, window.location.origin);
}

/** The state as it is now; the demo account never blocks anything. */
function current() {
  const app = useStore.getState();
  const active = app.demo ? null : useFocusStore.getState().active;
  const now = Date.now();
  return blockerState(active, active ? remainingMs(active, now) : 0, app.prefs.focus.blockedSites ?? [],
    now, `${window.location.origin}${window.location.pathname}`);
}

/** Tells the extension the state when it differs from what it was last told. */
function sync(force = false): void {
  const state = current();
  // The end time is fixed while a block runs; rounding keeps a re-read from counting as a change.
  const key = JSON.stringify({ ...state, until: state.until === null ? null : Math.round(state.until / 1000) });
  if (!force && key === lastSent) return;
  lastSent = key;
  post({ type: 'blocker', state });
}

let started = false;

export function initBlocker(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data as { source?: unknown; version?: unknown; blocking?: unknown } | null;
    if (!data || data.source !== 'deep-work-blocker' || typeof data.version !== 'string') return;
    const first = presence === null;
    presence = { version: data.version, blocking: typeof data.blocking === 'boolean' ? data.blocking : null };
    for (const listener of listeners) listener();
    // Just found: it may have missed a block that started before it loaded.
    if (first) sync(true);
  });
  useFocusStore.subscribe(() => sync());
  useStore.subscribe((state, previous) => {
    if (state.prefs.focus.blockedSites !== previous.prefs.focus.blockedSites || state.demo !== previous.demo) sync();
  });
  post({ type: 'ping' });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the extension is installed in this browser, and its version. */
export function useBlockerPresence(): BlockerPresence | null {
  return useSyncExternalStore(subscribe, () => presence, () => null);
}
