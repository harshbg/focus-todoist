import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

/** The room a menu keeps from the window's edges. */
const MARGIN = 8;
/** The gap between a button and its menu. */
const GAP = 6;

/**
 * Where a menu opened from a button goes, worked out from the menu's own size
 * before it paints: below the button, or above it when there is no room
 * below, and always inside the window. `content` is anything that changes the
 * menu's size while it is open, so it is measured again.
 */
export function usePopoverPlace(anchor: DOMRect | null, menu: RefObject<HTMLElement | null>, content?: unknown): CSSProperties {
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const element = menu.current;
    if (!anchor || !element) { setPlace(null); return; }
    const { width, height } = element.getBoundingClientRect();
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - height;
    const fitsBelow = below + height <= window.innerHeight - MARGIN;
    const top = fitsBelow || above < MARGIN
      ? Math.max(MARGIN, Math.min(below, window.innerHeight - MARGIN - height))
      : above;
    setPlace({ top, left: Math.max(MARGIN, Math.min(anchor.left, window.innerWidth - MARGIN - width)) });
  }, [anchor, menu, content]);
  // Until it is measured, it waits unseen where it will most likely go.
  return place ?? { top: (anchor?.bottom ?? 0) + GAP, left: anchor?.left ?? 0, visibility: 'hidden' };
}
