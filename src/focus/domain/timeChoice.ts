import { trailingEstimate } from '@/domain/shorthand';

/**
 * Picking how long a task takes (SPEC: time selector): five lengths a focus
 * block fits in, and a soft limit of two hours, past which the task is better
 * split into subtasks.
 */

export const TIME_CHOICES = [15, 30, 60, 90, 120] as const;

/** The longest a single task should run; more is a nudge to split it, never a block. */
export const MAX_TASK_MIN = 120;

/** Over the limit, and so worth splitting. */
export function overLimit(minutes: number | null): boolean {
  return minutes !== null && minutes > MAX_TASK_MIN;
}

/** Minutes written as the bracket shorthand reads them back: `15m`, `1h`, `1h30`. */
export function estimateToken(minutes: number): string {
  const whole = Math.max(1, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h${String(rest).padStart(2, '0')}`;
}

/**
 * A subtask line with its time set to `minutes`: the bracket at its end
 * replaced, added, or (for null) taken away. A line with no words keeps no time.
 */
export function withLineEstimate(line: string, minutes: number | null): string {
  const found = trailingEstimate(line);
  const body = (found ? line.slice(0, found.start) : line).trimEnd();
  if (!body.trim()) return line;
  return minutes === null ? body : `${body} (${estimateToken(minutes)})`;
}

/** The minutes a subtask line ends with, or null. */
export function lineEstimate(line: string): number | null {
  return trailingEstimate(line)?.minutes ?? null;
}

/** The subtasks' times added up; 0 when none has one. */
export function subtasksTotal(lines: readonly string[]): number {
  return lines.reduce((sum, line) => sum + (lineEstimate(line) ?? 0), 0);
}

/**
 * The time a new task is saved with: its own when it has one, otherwise what
 * its subtasks add up to, otherwise none.
 */
export function taskMinutes(own: number | null, lines: readonly string[]): number | null {
  if (own !== null) return own;
  const total = subtasksTotal(lines);
  return total > 0 ? total : null;
}
