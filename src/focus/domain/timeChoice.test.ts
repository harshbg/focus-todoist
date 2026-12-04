import { describe, expect, it } from 'vitest';
import { parseDurationInput } from '@/domain/estimates';
import {
  estimateToken, lineEstimate, MAX_TASK_MIN, overLimit, subtasksTotal, taskMinutes, TIME_CHOICES, withLineEstimate,
} from './timeChoice';

describe('time choices', () => {
  it('offers 15 min and the half hours up to the two-hour limit', () => {
    expect(TIME_CHOICES).toEqual([15, 30, 60, 90, 120]);
    expect(MAX_TASK_MIN).toBe(120);
    expect(overLimit(120)).toBe(false);
    expect(overLimit(150)).toBe(true);
    expect(overLimit(null)).toBe(false);
  });

  it('writes minutes the way the shorthand reads them back', () => {
    expect(TIME_CHOICES.map(estimateToken)).toEqual(['15m', '30m', '1h', '1h30', '2h']);
    expect(estimateToken(45)).toBe('45m');
    expect(estimateToken(125)).toBe('2h05');
    for (const minutes of [...TIME_CHOICES, 45, 125]) expect(parseDurationInput(estimateToken(minutes))).toBe(minutes);
  });

  it('sets, replaces and removes the time at the end of a subtask line', () => {
    expect(withLineEstimate('Draft the outline', 30)).toBe('Draft the outline (30m)');
    expect(withLineEstimate('Draft the outline (30m)', 90)).toBe('Draft the outline (1h30)');
    expect(withLineEstimate('Draft the outline (25)', 60)).toBe('Draft the outline (1h)');
    expect(withLineEstimate('Draft the outline (1h)', null)).toBe('Draft the outline');
    expect(withLineEstimate('Draft the outline', null)).toBe('Draft the outline');
    expect(withLineEstimate('  ', 30)).toBe('  ');
    expect(lineEstimate('Draft the outline (1h30)')).toBe(90);
    expect(lineEstimate('Draft the outline')).toBeNull();
  });

  it('gives a task without its own time the total of its subtasks', () => {
    const lines = ['Outline (30m)', 'Numbers (1h)', 'Review'];
    expect(subtasksTotal(lines)).toBe(90);
    expect(taskMinutes(null, lines)).toBe(90);
    expect(taskMinutes(45, lines)).toBe(45);
    expect(taskMinutes(null, ['Review'])).toBeNull();
  });
});
