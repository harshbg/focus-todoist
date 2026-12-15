import { useCallback, useRef, useState } from 'react';
import { parseISO, startOfMinute } from 'date-fns';
import { useStore } from '@/store/store';
import { plainTitle } from '@/domain/markdown';
import { durationMinutes, readEstimate } from '@/domain/estimates';
import type { Item } from '@/domain/types';
import { calendarUrl, googleCalendarUrl, sidecarLink, type CalendarId } from './domain/calendar';
import { offerCalendars, type CalendarLink } from './calendarFollowUps';

/**
 * Normalizes an API start date-time string so Todoist accepts it as a floating
 * or local datetime with seconds (e.g. "2026-10-28T14:30" -> "2026-10-28T14:30:00").
 */
export function normalizeStartDateTime(start: string): string {
  const trimmed = start.trim();
  if (trimmed.includes('T') && trimmed.split(':').length === 2) {
    return `${trimmed}:00`;
  }
  return trimmed;
}

/**
 * Determines whether a task can have a focus block planned on it.
 * Refuses null tasks, recurring tasks (which would overwrite their repeat rule),
 * dates that lack a specific time of day, and, given `now`, a start before the
 * current minute: a date field's min only guides its picker, and a typed past
 * date would make the task overdue at once.
 */
export function canPlanBlock(task: Item | null, start: string, minutes?: number, now?: Date): boolean {
  if (!task) return false;
  if (task.due?.is_recurring) return false;
  const trimmed = start.trim();
  if (!trimmed || !trimmed.includes('T')) return false;
  if (minutes !== undefined && (!Number.isFinite(minutes) || minutes <= 0)) {
    return false;
  }
  if (now) {
    // Parsed, not compared as text: a task's own due time can be in UTC (…Z).
    const at = parseISO(trimmed);
    if (Number.isNaN(at.getTime()) || at < startOfMinute(now)) return false;
  }
  return true;
}

/**
 * Tests whether a new task in the composer can be scheduled on Google Calendar (PLAN-UI.md §2).
 * It only does something when the new task has a date with a time of day.
 */
export function canAddToCalendar(date?: string | null): boolean {
  if (!date) return false;
  return date.trim().includes('T');
}

/**
 * Computes the planned block length in minutes for a composer task (PLAN-UI.md §2):
 * the task's estimate if given and positive, else 60 minutes.
 */
export function composerPlanLength(minutes?: number | null): number {
  return minutes !== null && minutes !== undefined && minutes > 0 ? minutes : 60;
}

/**
 * Computes the initial planned block length in minutes for a task:
 * prefilled with the task's duration or estimate if it has one, else 60 minutes.
 */
export function initialPlanLength(task: Item | null): number {
  if (!task) return 60;
  const fromDuration = durationMinutes(task.duration);
  if (fromDuration !== null && fromDuration > 0) return fromDuration;
  const fromEstimate = readEstimate(task).minutes;
  if (fromEstimate !== null && fromEstimate > 0) return fromEstimate;
  return 60;
}

/**
 * Builds the Google Calendar event creation URL for a planned focus block,
 * embedding the sidecar deep-work URL in its details.
 */
export function getCalendarUrl(
  task: Pick<Item, 'id' | 'content'>,
  start: string,
  minutes: number,
  baseOriginAndPath?: string,
): string {
  const base = baseOriginAndPath
    ?? (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '');
  const link = sidecarLink(base, task.id, minutes);
  return googleCalendarUrl({
    title: plainTitle(task.content),
    start: start.trim(),
    minutes,
    link,
  });
}

/** The "new event" links of the chosen calendars for a planned block, in the order they are offered. */
export function calendarLinks(
  task: Pick<Item, 'id' | 'content'>,
  start: string,
  minutes: number,
  calendars: readonly CalendarId[],
  baseOriginAndPath?: string,
): CalendarLink[] {
  const base = baseOriginAndPath
    ?? (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '');
  const input = { title: plainTitle(task.content), start: start.trim(), minutes, link: sidecarLink(base, task.id, minutes) };
  return calendars.map((id) => ({ id, url: calendarUrl(id, input) }));
}

/**
 * Builds the Google Calendar event creation URL for a newly created composer task (PLAN-UI.md §2).
 * Length defaults to the task's estimate if given, else 60 minutes.
 */
export function composerCalendarLinks(
  id: string,
  content: string,
  start: string,
  minutes: number | null | undefined,
  calendars: readonly CalendarId[],
  baseOriginAndPath?: string,
): CalendarLink[] {
  return calendarLinks({ id, content }, start, composerPlanLength(minutes), calendars, baseOriginAndPath);
}

export function composerCalendarUrl(
  id: string,
  content: string,
  start: string,
  minutes?: number | null,
  baseOriginAndPath?: string,
): string {
  const length = composerPlanLength(minutes);
  return getCalendarUrl({ id, content }, start, length, baseOriginAndPath);
}

export type PlanBlockSchedule = (
  task: Item,
  start: string,
  minutes: number,
  calendars: readonly CalendarId[],
) => Promise<boolean>;

export interface PlanBlockHook extends PlanBlockSchedule {
  schedule: PlanBlockSchedule;
  saving: boolean;
}

/**
 * Shared hook to schedule a planned focus block on a task (PLAN-UI.md §1).
 *
 * Synchronously opens Google Calendar in a new tab if requested (before any await,
 * avoiding browser popup blockers), then writes the due date-time and duration to Todoist.
 */
export function usePlanBlock(): PlanBlockHook {
  const updateTask = useStore((state) => state.updateTask);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const schedule = useCallback<PlanBlockSchedule>(
    async (task, start, minutes, calendars) => {
      if (!canPlanBlock(task, start, minutes, new Date()) || savingRef.current) {
        return false;
      }

      // A click may open one tab: the first calendar opens now, before any await,
      // and the others wait as buttons, each opened by a click of its own.
      const [first, ...rest] = calendarLinks(task, start, minutes, calendars);
      if (first && typeof window !== 'undefined') window.open(first.url, '_blank', 'noopener');

      savingRef.current = true;
      setSaving(true);
      try {
        const date = normalizeStartDateTime(start);
        await updateTask(task.id, {
          due: { date, string: date, lang: 'en', timezone: null, is_recurring: false },
          duration: { amount: minutes, unit: 'minute' },
        });
        if (rest.length > 0) offerCalendars(rest);
        return true;
      } catch {
        return false;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [updateTask],
  );

  const hookResult = Object.assign(
    (t: Item, s: string, m: number, c: readonly CalendarId[]) => schedule(t, s, m, c),
    { schedule, saving },
  );

  return hookResult;
}
