import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/Icon';
import { useT } from '@/hooks/useT';
import { setFocusPreferences, useFocusPreferences } from '../store';
import { CALENDAR_SHORT, CalendarChoices } from './CalendarChoices';
import { usePopoverPlace } from './popoverPlace';

/**
 * The composer's calendar chip: it says which calendars the new task's block
 * goes to ("+ Calendar" when none), and opens the three checkboxes. The
 * choice is the same remembered one the planning dialog uses.
 *
 * The checkboxes float outside the row of chips, which scrolls sideways on a
 * phone and would cut them off, and are placed to stay inside the window.
 */
export function CalendarChip({ disabled }: { disabled: boolean }) {
  const { t } = useT();
  const { calendars } = useFocusPreferences();
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const place = usePopoverPlace(anchor, pop);
  useEffect(() => {
    if (!anchor) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!pop.current?.contains(target) && !button.current?.contains(target)) setAnchor(null);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); setAnchor(null); button.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape, true); };
  }, [anchor]);
  const on = calendars.length > 0;
  return <span className="fx-calchip-wrap">
    <button
      ref={button}
      type="button"
      className={`fselect-face chipface fx-calchip${on ? '' : ' unset'}`}
      aria-expanded={Boolean(anchor)}
      aria-haspopup="dialog"
      disabled={disabled}
      title={disabled ? t('focus.planCalendarNoTime') : undefined}
      onClick={() => setAnchor((open) => (open ? null : button.current?.getBoundingClientRect() ?? null))}
    >
      <Icon name="calendar" size="sm" />
      <span className="fselect-value">{on ? calendars.map((id) => t(CALENDAR_SHORT[id])).join(' + ') : t('focus.planCalendarAdd')}</span>
    </button>
    {anchor && createPortal(
      <div ref={pop} className="popover fx-calpop" role="dialog" aria-label={t('focus.calAddTo')} style={place}>
        <CalendarChoices value={calendars} onChange={(next) => setFocusPreferences({ calendars: next })} rowClassName="checkrow" />
      </div>,
      // Inside the task window it must live in it: a modal dialog sits above the rest of the page.
      button.current?.closest('dialog') ?? document.body,
    )}
  </span>;
}
