import type { CSSProperties } from 'react';
import { Icon } from '@/components/Icon';
import { useT } from '@/hooks/useT';

type Priority = 1 | 2 | 3 | 4;

/**
 * Priority in the add-task panel: the four levels always in view, each in its
 * own colour, one click away. P4 is Todoist's "no priority" and the default.
 */
export function PriorityButtons({ value, onChange }: { value: Priority; onChange: (next: Priority) => void }) {
  const { t } = useT();
  return <div className="pb-row" role="radiogroup" aria-label={t('composer.priority')}>
    <span className="pb-label"><Icon name="flag" size="sm" style={{ color: `var(--p${value})` }} /><span className="pb-text">{t('composer.priority')}</span></span>
    <span className="pb-set">
      {([1, 2, 3, 4] as const).map((level) => <button key={level} type="button" role="radio" aria-checked={value === level}
        className="pb" style={{ '--pc': `var(--p${level})` } as CSSProperties}
        title={t(level === 4 ? 'focus.priorityNone' : 'focus.priorityLevel', { level })}
        onClick={() => onChange(level)}>P{level}</button>)}
    </span>
  </div>;
}
