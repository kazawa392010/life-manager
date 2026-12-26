import { describe, expect, it } from 'vitest';
import { datesForTask, matchesDate } from '../src/lib/recurrence';
import type { Task } from '../src/types';

const TZ = 'Asia/Ho_Chi_Minh';

function baseTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Test',
    description: '',
    category: '',
    priority: 'medium',
    kind: 'one_off',
    recurrence: { kind: 'one_off' },
    notification: { enabled: false },
    requiresEvidence: false,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('recurrence: one_off', () => {
  it('matches only its scheduled date', () => {
    const task = baseTask({ kind: 'one_off', scheduledDate: '2026-03-10' });
    expect(matchesDate(task, '2026-03-10', TZ)).toBe(true);
    expect(matchesDate(task, '2026-03-11', TZ)).toBe(false);
    expect(matchesDate(task, '2026-03-09', TZ)).toBe(false);
  });

  it('never matches when archived', () => {
    const task = baseTask({ kind: 'one_off', scheduledDate: '2026-03-10', isArchived: true });
    expect(matchesDate(task, '2026-03-10', TZ)).toBe(false);
  });
});

describe('recurrence: daily', () => {
  it('matches every day from creation date onward', () => {
    const task = baseTask({ kind: 'daily', createdAt: '2026-03-01T00:00:00.000Z' });
    expect(matchesDate(task, '2026-02-28', TZ)).toBe(false); // before creation
    expect(matchesDate(task, '2026-03-01', TZ)).toBe(true);
    expect(matchesDate(task, '2026-04-15', TZ)).toBe(true);
  });

  it('stops matching after recurrenceEndDate', () => {
    const task = baseTask({
      kind: 'daily',
      createdAt: '2026-03-01T00:00:00.000Z',
      recurrence: { kind: 'daily', recurrenceEndDate: '2026-03-10' },
    });
    expect(matchesDate(task, '2026-03-10', TZ)).toBe(true);
    expect(matchesDate(task, '2026-03-11', TZ)).toBe(false);
  });

  it('produces a contiguous run of dates in a range', () => {
    const task = baseTask({ kind: 'daily', createdAt: '2026-03-01T00:00:00.000Z' });
    const dates = datesForTask(task, '2026-03-05', '2026-03-09', TZ);
    expect(dates).toEqual(['2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09']);
  });
});

describe('recurrence: weekly / custom_days', () => {
  it('matches only the selected weekdays', () => {
    // 2026-03-02 is a Monday
    const task = baseTask({
      kind: 'weekly',
      createdAt: '2026-01-01T00:00:00.000Z',
      recurrence: { kind: 'weekly', daysOfWeek: [1] }, // Monday only
    });
    expect(matchesDate(task, '2026-03-02', TZ)).toBe(true); // Monday
    expect(matchesDate(task, '2026-03-03', TZ)).toBe(false); // Tuesday
    expect(matchesDate(task, '2026-03-09', TZ)).toBe(true); // next Monday
  });

  it('custom_days supports multiple weekdays', () => {
    const task = baseTask({
      kind: 'custom_days',
      createdAt: '2026-01-01T00:00:00.000Z',
      recurrence: { kind: 'custom_days', daysOfWeek: [2, 4] }, // Tue, Thu
    });
    const dates = datesForTask(task, '2026-03-02', '2026-03-08', TZ); // Mon..Sun
    expect(dates).toEqual(['2026-03-03', '2026-03-05']);
  });

  it('does not match when no days selected', () => {
    const task = baseTask({
      kind: 'weekly',
      createdAt: '2026-01-01T00:00:00.000Z',
      recurrence: { kind: 'weekly', daysOfWeek: [] },
    });
    expect(matchesDate(task, '2026-03-02', TZ)).toBe(false);
  });
});

describe('recurrence: date_range', () => {
  it('matches inclusively within the range only', () => {
    const task = baseTask({
      kind: 'date_range',
      recurrence: { kind: 'date_range', rangeStart: '2026-05-01', rangeEnd: '2026-05-05' },
    });
    expect(matchesDate(task, '2026-04-30', TZ)).toBe(false);
    expect(matchesDate(task, '2026-05-01', TZ)).toBe(true);
    expect(matchesDate(task, '2026-05-05', TZ)).toBe(true);
    expect(matchesDate(task, '2026-05-06', TZ)).toBe(false);
  });

  it('does not match without both bounds set', () => {
    const task = baseTask({ kind: 'date_range', recurrence: { kind: 'date_range', rangeStart: '2026-05-01' } });
    expect(matchesDate(task, '2026-05-02', TZ)).toBe(false);
  });
});

describe('datesForTask: no duplicate-record risk', () => {
  it('returns each applicable date exactly once (never duplicated) for a daily task', () => {
    const task = baseTask({ kind: 'daily', createdAt: '2026-01-01T00:00:00.000Z' });
    const dates = datesForTask(task, '2026-03-01', '2026-03-10', TZ);
    expect(new Set(dates).size).toBe(dates.length);
    expect(dates.length).toBe(10);
  });
});
