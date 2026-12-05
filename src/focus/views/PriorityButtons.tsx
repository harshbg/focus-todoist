import type { ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { useT } from '@/hooks/useT';

type Priority = 1 | 2 | 3 | 4;

/**
 * Priority in the add-task window: the task panel's own four pills (same
 * markup and classes, so the same look and keys), always in view. P4 is
 * Todoist's "no priority" and the default.
 */
export function PriorityButtons({ value, onChange }: { value: Priority; onChange: (next: Priority) => void }) {
  const { t } = useT();
  return <div className="priopills" data-priority={value} role="radiogroup" aria-label={t('detail.priority')}>
    {([1, 2, 3, 4] as const).map((level) => <button key={level} type="button" role="radio" aria-checked={value === level}
      tabIndex={value === level ? 0 : -1} className={`priopill p${level}`}
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
        const next = ((level - 1 + direction + 4) % 4 + 1) as Priority;
        onChange(next);
        event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`.priopill.p${next}`)?.focus();
      }}
      onClick={() => onChange(level)}>
      <Icon name="flag" size="sm" />{`P${level}`}
    </button>)}
  </div>;
}

/**
 * One row of the add-task panel, built as the task panel builds its rows (a
 * small label over the field), so both read alike. On a phone the label goes
 * and the control sits in the composer's row of chips (composerPanel.css).
 */
export function PanelProp({ label, children }: { label: string; children: ReactNode }) {
  return <div className="prop cx-prop"><span className="proplabel">{label}</span>{children}</div>;
}
