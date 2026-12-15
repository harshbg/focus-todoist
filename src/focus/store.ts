import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { request } from '@/api/client';
import { CursorGuard } from '@/api/pagination';
import type { Note } from '@/domain/types';
import { useStore } from '@/store/store';
import type { AppState } from '@/store/types';
import { mergeFocusComments, planTidy } from './domain/inboxComments';
import type { LogWrite } from './domain/logStore';
import { entryKey } from './domain/log';
import { planLogWrite, readFocusLog, removeEntry, upsertEntry } from './domain/logStore';
import { playChime, unlockChime } from './chime';
import { latestSignal, planSignalWrite } from './domain/signal';
import { blockEntry, isComplete, pauseBlock, readActiveBlock, resumeBlock, startBlock } from './domain/timer';
import type { ActiveBlock } from './domain/timer';
import type { FocusEntry, FocusPreferences, FocusRating } from './domain/types';

/**
 * The focus feature's live state, apart from the app's own store so upstream
 * merges stay simple. What is durable goes to Todoist through the app's
 * `useStore.getState().apply(...)` with the commands from `planLogWrite`; the
 * running block lives only on this device.
 *
 * The running block is kept in localStorage under ACTIVE_KEY (read back with
 * readActiveBlock) and shared live with other tabs and the sidecar window
 * through the `storage` event and a BroadcastChannel named BROADCAST_CHANNEL,
 * so starting, pausing or finishing in one window shows in all of them.
 * Every storage and channel access is wrapped in try/catch: private windows
 * and old browsers must still get a working timer for this tab.
 *
 * On load, a stored block whose time ran out while no tab was open is finished
 * at once (logged at its planned length), so closing the laptop mid-block
 * loses nothing.
 */

export const ACTIVE_KEY = 'tde.focus.active';
export const BROADCAST_CHANNEL = 'tde-focus';

export interface FocusStore {
  active: ActiveBlock | null;
  /** The block just logged, for the "Block logged" card; cleared by dismiss() or the next start(). */
  justLogged: FocusEntry | null;
  /** The length the last block was planned for: what the "continue" buttons offer first. */
  lastPlannedMin: number | null;

  start(input: Pick<ActiveBlock, 'mode' | 'focusMode' | 'taskId' | 'title' | 'lane' | 'plannedMin'>): void;
  pause(): void;
  resume(): void;
  /**
   * Ends the running block now. A focus block that qualifies (blockEntry) is
   * appended to the log and becomes justLogged; returns it, or null when
   * nothing was logged (unwind, too short, or no block).
   */
  finish(): Promise<FocusEntry | null>;
  /** Ends the running block without logging anything. */
  discard(): void;
  /** Sets the rating of justLogged, in the log too. */
  rate(rating: FocusRating | null): Promise<void>;
  dismiss(): void;
  /** "Log past focus": adds an entry with source 'manual'. */
  logManual(entry: Omit<FocusEntry, 'source'>): Promise<void>;
  /** Replaces the entry whose entryKey is `key` with it plus `patch` (which may move it to another week). */
  editEntry(key: string, patch: Partial<Omit<FocusEntry, 'source'>>): Promise<void>;
  deleteEntry(key: string): Promise<void>;
}

function storedActive(): ActiveBlock | null {
  try {
    return readActiveBlock(JSON.parse(window.localStorage.getItem(ACTIVE_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

let channel: BroadcastChannel | null = null;
let displayGeneration = 0;
try {
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(BROADCAST_CHANNEL);
  }
} catch {
  // The timer still works in this tab when channel access is unavailable.
}

function publishActive(active: ActiveBlock | null): void {
  try {
    if (active) window.localStorage.setItem(ACTIVE_KEY, JSON.stringify(active));
    else window.localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Private windows may disallow local storage.
  }
  try {
    channel?.postMessage(active);
  } catch {
    // A failed channel must not stop the local timer.
  }
}

/** A random id for this browser, so its own signal is told apart from another device's. */
const DEVICE_KEY = 'tde.focus.device';
/** The `updatedAt` of the newest signal this browser wrote or followed. */
const SIGNAL_AT_KEY = 'tde.focus.signalAt';

function readStored(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function writeStored(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch { /* Private windows: kept in memory below. */ }
}

const deviceId = typeof window === 'undefined' ? 'server' : readStored(DEVICE_KEY) ?? (() => {
  const id = Math.random().toString(36).slice(2, 12);
  writeStored(DEVICE_KEY, id);
  return id;
})();
let signalAt = Number(typeof window === 'undefined' ? 0 : readStored(SIGNAL_AT_KEY) ?? 0) || 0;

function noteSignalAt(at: number): void {
  signalAt = at;
  writeStored(SIGNAL_AT_KEY, String(at));
}

/**
 * A change made here: shared with this browser's other tabs at once, and with
 * other devices through the signal comment (docs/focus/SIGNAL.md), which they
 * pick up on their next sync.
 */
function shareActive(active: ActiveBlock | null): void {
  publishActive(active);
  const now = Date.now();
  noteSignalAt(now);
  void (async () => {
    // Read the signal comment first, or a second one would be added beside it.
    await loadFocusComments();
    const app = useStore.getState();
    if (!app.ready || !app.connected) return;
    const plan = planSignalWrite(app.snapshot, { v: 1, updatedAt: now, device: deviceId, active }, new Date(now));
    if (plan) await applyFocusWrite(plan);
  })();
}

/**
 * A change made on another device: followed here when its signal is newer
 * than anything this browser did or saw. Only this tab's copy changes; the
 * device that made the change already wrote the log if there was one.
 */
export function followSignal(): void {
  const app = useStore.getState();
  if (!app.ready || !app.connected) return;
  const signal = latestSignal(app.snapshot);
  if (!signal || signal.updatedAt <= signalAt) return;
  noteSignalAt(signal.updatedAt);
  if (signal.device === deviceId) return;
  const local = useFocusStore.getState().active;
  if (JSON.stringify(local) === JSON.stringify(signal.active)) return;
  useFocusStore.setState(signal.active ? { active: signal.active, justLogged: null } : { active: null });
  publishActive(signal.active);
}

/**
 * The log as Todoist holds it now. A tab in the background stops polling, and
 * a block often ends in one, so it reads first: writing from a stale copy would
 * add a second comment for the week or drop a block saved on another device.
 */
async function freshEntries(): Promise<FocusEntry[]> {
  await useStore.getState().refresh();
  await loadFocusComments();
  return readFocusLog(useStore.getState().snapshot);
}

async function writeLog(after: FocusEntry[]): Promise<void> {
  const plan = planLogWrite(useStore.getState().snapshot, after, new Date());
  if (plan) await applyFocusWrite(plan);
}

/**
 * Bumped around every focus write: a read of the comments that overlaps one
 * may hold the comment as it was, and must not put that back on the screen.
 */
let writeGeneration = 0;

async function applyFocusWrite(write: LogWrite): Promise<void> {
  writeGeneration += 1;
  try {
    await useStore.getState().apply(write.commands, write.optimistic);
  } finally {
    writeGeneration += 1;
  }
}

let loading: Promise<void> | null = null;
/** When the next read after a sync may run: pushed out further after each failed read. */
let nextLoadAt = 0;
let failedLoads = 0;

/** How often the comments are read again while the app syncs: about every other poll. */
const RELOAD_AFTER_MS = 60_000;
/** The longest a failing read waits before the next sync tries again. */
const MAX_RELOAD_BACKOFF_MS = 15 * 60_000;
/** The Inbox's own comments are a few per week once tidied; more pages than this is a loop. */
const MAX_COMMENT_PAGES = 20;

/**
 * The focus log and signal as Todoist holds them now. Todoist's sync leaves
 * out comments on the Inbox (it shares them only for shared projects), so
 * they are read here, as the settings comment is; without this a device sees
 * only the comments it wrote itself, and writes a new comment each time.
 * Whatever pile an older version left is tidied once it is read.
 */
export function loadFocusComments(): Promise<void> {
  loading ??= (async () => {
    const app = useStore.getState();
    const inbox = app.snapshot.user?.inbox_project_id;
    if (!app.ready || !app.connected || app.demo || !inbox) return;
    const generation = writeGeneration;
    const found: Note[] = [];
    let cursor: string | undefined;
    // A cursor that repeats or never ends must not page forever.
    const guard = new CursorGuard(MAX_COMMENT_PAGES);
    do {
      const page = await request<{ results: Note[]; next_cursor?: string | null }>(
        '/comments', { query: { project_id: inbox, limit: 100, cursor } },
      );
      found.push(...page.results);
      guard.next(page.next_cursor);
      cursor = page.next_cursor ?? undefined;
    } while (cursor);
    failedLoads = 0;
    // A read that overlapped a write is dropped, and the next sync reads again.
    if (generation !== writeGeneration) return;
    nextLoadAt = Date.now() + RELOAD_AFTER_MS;
    useStore.setState((state) => ({ snapshot: mergeFocusComments(state.snapshot, found) }));
    for (const write of planTidy(useStore.getState().snapshot, new Date())) await applyFocusWrite(write);
  })().catch(() => {
    // Read again on a later sync, waiting longer each time it fails in a row.
    failedLoads += 1;
    nextLoadAt = Date.now() + Math.min(RELOAD_AFTER_MS * 2 ** failedLoads, MAX_RELOAD_BACKOFF_MS);
  }).finally(() => { loading = null; });
  return loading;
}

export const useFocusStore = create<FocusStore>()((set, get) => ({
  active: typeof window === 'undefined' ? null : storedActive(),
  justLogged: null,
  lastPlannedMin: null,
  start(input) {
    unlockChime();
    const active = startBlock(input, Date.now());
    displayGeneration += 1;
    set({ active, justLogged: null });
    shareActive(active);
  },
  pause() {
    const current = get().active;
    if (!current) return;
    const active = pauseBlock(current, Date.now());
    if (active === current) return;
    set({ active });
    shareActive(active);
  },
  resume() {
    const current = get().active;
    if (!current) return;
    const active = resumeBlock(current, Date.now());
    if (active === current) return;
    set({ active });
    shareActive(active);
  },
  async finish() {
    const current = get().active;
    if (!current) return null;
    const now = Date.now();
    const entry = blockEntry(current, now);
    const generation = displayGeneration;
    set({ active: null, lastPlannedMin: current.plannedMin });
    shareActive(null);
    // A block that ran its full length rings; one stopped early does not.
    if (isComplete(current, now) && useStore.getState().prefs.focus.sound) playChime();
    if (!entry) return null;
    const entries = await freshEntries();
    await writeLog(upsertEntry(entries, entry));
    if (generation === displayGeneration) set({ justLogged: entry });
    return entry;
  },
  discard() {
    if (!get().active) return;
    set({ active: null });
    shareActive(null);
  },
  async rate(rating) {
    const current = get().justLogged;
    if (!current) return;
    const generation = displayGeneration;
    const entry = { ...current, rating };
    const entries = await freshEntries();
    await writeLog(upsertEntry(entries, entry));
    if (generation === displayGeneration) set({ justLogged: entry });
  },
  dismiss() {
    displayGeneration += 1;
    set({ justLogged: null });
  },
  async logManual(entry) {
    const entries = await freshEntries();
    await writeLog(upsertEntry(entries, { ...entry, source: 'manual' }));
  },
  async editEntry(key, patch) {
    const entries = await freshEntries();
    const current = entries.find((entry) => entryKey(entry) === key);
    if (!current) return;
    const generation = displayGeneration;
    const updated = { ...current, ...patch };
    await writeLog(upsertEntry(removeEntry(entries, key), updated));
    const justLogged = get().justLogged;
    if (generation === displayGeneration && justLogged && entryKey(justLogged) === key) set({ justLogged: updated });
  },
  async deleteEntry(key) {
    const entries = await freshEntries();
    const generation = displayGeneration;
    await writeLog(removeEntry(entries, key));
    const justLogged = get().justLogged;
    if (generation === displayGeneration && justLogged && entryKey(justLogged) === key) set({ justLogged: null });
  },
}));

/** What a change in the app's state sets off here. Exported for its test. */
export function followApp(state: AppState, previous: AppState): void {
  // A sync just ended (or the account just arrived): read the focus comments it left out.
  const synced = previous.syncState === 'syncing' && state.syncState !== 'syncing';
  const arrived = state.ready && state.connected && !(previous.ready && previous.connected);
  if (arrived || (synced && Date.now() >= nextLoadAt)) void loadFocusComments();
  // The signal is a comment: only a change to the comments can bring a new one.
  if (arrived || state.snapshot.notes !== previous.snapshot.notes) followSignal();
  finishExpired();
}

function finishExpired(): void {
  const app = useStore.getState();
  const active = useFocusStore.getState().active;
  if (app.ready && app.connected && active && isComplete(active, Date.now())) {
    void useFocusStore.getState().finish();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== ACTIVE_KEY) return;
    let active: ActiveBlock | null = null;
    try {
      active = readActiveBlock(JSON.parse(event.newValue ?? 'null'));
    } catch {
      // Malformed data from another tab is treated as no running block.
    }
    useFocusStore.setState({ active });
    finishExpired();
  });
  if (channel) {
    try {
      channel.onmessage = (event: MessageEvent<unknown>) => {
        try {
          useFocusStore.setState({ active: readActiveBlock(event.data) });
          finishExpired();
        } catch {
          // A malformed message must not interrupt this tab's timer.
        }
      };
    } catch {
      // The storage event still shares the timer when a channel cannot listen.
    }
  }
  useStore.subscribe(followApp);
  void loadFocusComments();
  // The blocker extension, when installed, hears about blocks from here (blocker.ts).
  void import('./blocker').then(({ initBlocker }) => initBlocker());
  followSignal();
  finishExpired();
}

export function useFocusLog(): FocusEntry[] {
  const notes = useStore((state) => state.snapshot.notes);
  const projects = useStore((state) => state.snapshot.projects);
  // The user names the Inbox, which holds the log; it can arrive after the notes.
  const user = useStore((state) => state.snapshot.user);
  return useMemo(() => readFocusLog({ ...useStore.getState().snapshot, notes, projects, user }), [notes, projects, user]);
}

export function useFocusPreferences(): FocusPreferences {
  return useStore((state) => state.prefs.focus);
}

export function setFocusPreferences(patch: Partial<FocusPreferences>): void {
  const app = useStore.getState();
  app.setPrefs({ focus: { ...app.prefs.focus, ...patch } });
}

export function useFocusNow(intervalMs = 1000): number {
  const active = useFocusStore((state) => state.active);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active || active.pausedAt !== null) return;
    let finishing = false;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (!finishing && isComplete(active, current)) {
        finishing = true;
        void useFocusStore.getState().finish();
      }
    };
    tick();
    const timer = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(timer);
  }, [active, intervalMs]);
  return now;
}

/**
 * Also exported from this file:
 *
 *   export const useFocusStore: UseBoundStore<StoreApi<FocusStore>>  (zustand `create`)
 *   export function useFocusLog(): FocusEntry[]
 *     — readFocusLog of the app's snapshot, memoised on the snapshot's notes and projects.
 *   export function useFocusPreferences(): FocusPreferences
 *     — the app's `prefs.focus`.
 *   export function setFocusPreferences(patch: Partial<FocusPreferences>): void
 *     — `useStore.getState().setPrefs({ focus: { ...current, ...patch } })`.
 *   export function useFocusNow(intervalMs = 1000): number
 *     — Date.now(), re-rendering every intervalMs while a block is running and
 *       not paused (no timer otherwise); when the running block completes, it
 *       calls finish() once.
 *
 * Every log change reads the current entries with readFocusLog, changes them
 * (upsertEntry / removeEntry), and sends planLogWrite's result through apply;
 * a null plan sends nothing.
 */
export type { FocusPreferences };
