import { useSyncExternalStore, type SVGProps } from 'react';

/** Half a second lit, half a second dim. */
const BLINK_MS = 500;

/** Read from the clock, so the bricks on the page blink together. */
function litNow(): boolean {
  return Math.floor(Date.now() / BLINK_MS) % 2 === 0;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/* One timer for every blinking brick on the page, running only while one is shown. */
const listeners = new Set<() => void>();
let lit = true;
let timer = 0;

function tick(): void {
  lit = litNow();
  for (const listener of listeners) listener();
  timer = window.setTimeout(tick, BLINK_MS - (Date.now() % BLINK_MS));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1 && !prefersReducedMotion()) tick();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.clearTimeout(timer);
  };
}

/**
 * The brick being laid right now, blinking so the work in progress has a
 * place. It was a CSS animation of the fill, which the browser restyles on
 * every frame, 60 times a second, for as long as a block runs: about two
 * thirds of the Focus page's work. This changes one class twice a second.
 */
export function FillingRect({ className, ...rect }: SVGProps<SVGRectElement>) {
  const on = useSyncExternalStore(subscribe, () => lit, () => true);
  return <rect {...rect} className={[className, 'px-filling', on ? 'is-lit' : null].filter(Boolean).join(' ')} />;
}
