import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EstimateField } from '@/components/EstimateField';
import { Icon } from '@/components/Icon';
import { formatDuration } from '@/domain/estimates';
import { useT } from '@/hooks/useT';
import { TIME_CHOICES } from '../domain/timeChoice';
import './timeChoice.css';

/**
 * How long a task takes, picked in one click (15 min to 2 h) or typed under
 * Custom. `chip` is the task's own time in the composer's row of chips; `line`
 * is the small clock at the end of a subtask line. `fallback` is what the
 * chip shows, quietly, when the task has no time of its own but its subtasks
 * add up to one.
 */
export function TimeChoice({ minutes, onChange, variant, fallback = null, disabled = false, label, emptyText }: {
  minutes: number | null;
  onChange: (minutes: number | null) => void;
  variant: 'chip' | 'line';
  fallback?: number | null;
  disabled?: boolean;
  label?: string;
  /** What the chip says with no time at all; the composer's own word by default. */
  emptyText?: string;
}) {
  const { t, locale } = useT();
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [custom, setCustom] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // Placed from the menu's own size, before it paints: inside the window, and above the button when there is no room below.
  useLayoutEffect(() => {
    if (!anchor || !menu.current) { setPlace(null); return; }
    const { width, height } = menu.current.getBoundingClientRect();
    const below = anchor.bottom + 6;
    const top = below + height > window.innerHeight - 8 && anchor.top - 6 - height >= 8 ? anchor.top - 6 - height : below;
    setPlace({ top, left: Math.max(8, Math.min(anchor.left, window.innerWidth - 8 - width)) });
  }, [anchor, custom]);
  const close = (refocus = false) => {
    setAnchor(null);
    setCustom(false);
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!anchor) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) close();
    };
    // Escape closes this menu only, not the task window around it.
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close(true); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape, true);
    };
  }, [anchor]);

  const pick = (next: number | null) => { onChange(next); close(true); };
  const name = label ?? t('focus.timeLabel');
  const shown = minutes ?? fallback;
  const face = variant === 'chip'
    ? <button ref={button} type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={Boolean(anchor)}
      className={`fselect-face chipface${shown === null ? ' unset' : ''}${minutes === null && shown !== null ? ' tc-fallback' : ''}`}
      title={minutes === null && fallback ? t('focus.timeFromSubtasks') : undefined}
      onClick={() => setAnchor((open) => (open ? null : button.current?.getBoundingClientRect() ?? null))}>
      <Icon name="clock" size="sm" />
      <span className="fselect-value">{shown === null ? emptyText ?? t('composer.duration') : formatDuration(shown, locale)}</span>
      {minutes === null && fallback ? <span className="tc-sum">· {t('focus.timeSubtasksShort')}</span> : null}
    </button>
    : <button ref={button} type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={Boolean(anchor)}
      className={`tc-line${minutes === null ? '' : ' is-set'}`} aria-label={name} title={name}
      onClick={() => setAnchor((open) => (open ? null : button.current?.getBoundingClientRect() ?? null))}>
      <Icon name="clock" size="sm" />
      {minutes !== null && <span>{formatDuration(minutes, locale)}</span>}
    </button>;

  return <>
    {face}
    {anchor && createPortal(
      <div ref={menu} className="tc-menu" role="menu" aria-label={name}
        style={place ?? { top: anchor.bottom + 6, left: anchor.left, visibility: 'hidden' }}>
        <div className="tc-choices">
          {TIME_CHOICES.map((choice) => <button key={choice} type="button" role="menuitemradio" aria-checked={minutes === choice}
            className="chip" aria-pressed={minutes === choice} onClick={() => pick(choice)}>{formatDuration(choice, locale)}</button>)}
        </div>
        {custom
          ? <span className="tc-custom-field">
            <EstimateField autoFocus minutes={minutes} onCommit={(value) => pick(value)} onCancel={() => setCustom(false)} />
          </span>
          : <div className="tc-foot">
            <button type="button" role="menuitem" className="btn quiet sm" onClick={() => setCustom(true)}>{t('focus.timeCustom')}</button>
            {minutes !== null && <button type="button" role="menuitem" className="btn quiet sm" onClick={() => pick(null)}>{t('focus.timeNone')}</button>}
          </div>}
      </div>,
      // Inside the task window the menu must live in it: a modal dialog sits above the rest of the page.
      button.current?.closest('dialog') ?? document.body,
    )}
  </>;
}
