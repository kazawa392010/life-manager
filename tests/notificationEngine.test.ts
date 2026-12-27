import { describe, expect, it } from 'vitest';
import { buildDueNotifications, isWithinQuietHours, GOAL_DEADLINE_WARNING_DAYS } from '../src/lib/notificationEngine';
import type { Goal, NotificationPreferences, Task, TaskOccurrence } from '../src/types';
import { addDaysISO, todayISODate } from '../src/lib/dates';

const TZ = 'Asia/Ho_Chi_Minh';

function basePrefs(overrides: Partial<NotificationPreferences> = {}): NotificationPreferences {
  return {
    masterEnabled: true,
    quietHoursStart: null,
    quietHoursEnd: null,
    categories: {
      upcoming_task: true,
      overdue_task: true,
      daily_review: true,
      unconfirmed_tasks: true,
      wake_up: true,
      goal_reminder: true,
      goal_deadline: true,
      weekly_summary: true,
      ai_suggestion: true,
    },
    ...overrides,
  };
}

function baseTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Đọc sách',
    description: '',
    category: '',
    priority: 'medium',
    kind: 'one_off',
    recurrence: { kind: 'one_off' },
    notification: { enabled: true, remindBeforeMinutes: 15 },
    requiresEvidence: false,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function baseOcc(overrides: Partial<TaskOccurrence> = {}): TaskOccurrence {
  return {
    id: 'o1',
    taskId: 't1',
    userId: 'u1',
    occurrenceDate: todayISODate(TZ),
    status: 'pending',
    priority: 'medium',
    scheduledStart: null,
    scheduledEnd: null,
    actualStart: null,
    actualEnd: null,
    note: '',
    evidenceRequired: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function baseGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'g1',
    userId: 'u1',
    title: 'Chạy marathon',
    description: '',
    reason: '',
    timeframe: 'long',
    priority: 'medium',
    dueDate: null,
    status: 'active',
    progressPercent: 0,
    remindDaily: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

describe('isWithinQuietHours', () => {
  it('returns false when either bound is missing', () => {
    expect(isWithinQuietHours('23:00', null, '07:00')).toBe(false);
    expect(isWithinQuietHours('23:00', '22:00', null)).toBe(false);
  });

  it('handles a non-wrapping window', () => {
    expect(isWithinQuietHours('13:00', '12:00', '14:00')).toBe(true);
    expect(isWithinQuietHours('15:00', '12:00', '14:00')).toBe(false);
  });

  it('handles a window that wraps past midnight', () => {
    expect(isWithinQuietHours('23:30', '22:30', '07:00')).toBe(true);
    expect(isWithinQuietHours('03:00', '22:30', '07:00')).toBe(true);
    expect(isWithinQuietHours('12:00', '22:30', '07:00')).toBe(false);
  });
});

describe('buildDueNotifications', () => {
  const noWakeUp = { enabled: false, expectedTime: '06:30', confirmedToday: false };

  it('returns nothing when the master toggle is off', () => {
    const result = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs({ masterEnabled: false }),
      dailyReviewTime: '21:30',
      wakeUp: noWakeUp,
      tasks: [],
      occurrences: [],
      goals: [],
    });
    expect(result).toEqual([]);
  });

  it('returns nothing during quiet hours, even if other conditions would fire', () => {
    const result = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs({ quietHoursStart: '00:00', quietHoursEnd: '23:59' }),
      dailyReviewTime: '00:00',
      wakeUp: noWakeUp,
      tasks: [],
      occurrences: [],
      goals: [],
    });
    expect(result).toEqual([]);
  });

  it('fires upcoming_task within the remind-before window, not outside it', () => {
    const now = new Date();
    const soon = new Date(now.getTime() + 10 * 60000).toISOString();
    const far = new Date(now.getTime() + 60 * 60000).toISOString();
    const task = baseTask();
    const occSoon = baseOcc({ id: 'o-soon', scheduledStart: soon });
    const occFar = baseOcc({ id: 'o-far', scheduledStart: far });
    const result = buildDueNotifications({
      now,
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '21:30',
      wakeUp: noWakeUp,
      tasks: [task],
      occurrences: [occSoon, occFar],
      goals: [],
    });
    const upcoming = result.filter((r) => r.category === 'upcoming_task');
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0].relatedEntityId).toBe('o-soon');
    expect(upcoming[0].dedupeKey).toBe('upcoming_task:o-soon');
  });

  it('fires a daily overdue notification after a recurring task report deadline', () => {
    const today = '2026-12-27';
    const now = new Date('2026-12-27T14:00:00+07:00');
    const task = baseTask({
      kind: 'daily',
      recurrence: { kind: 'daily', dailyDueTime: '13:30' },
    });
    const result = buildDueNotifications({
      now,
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '23:00',
      wakeUp: noWakeUp,
      tasks: [task],
      occurrences: [baseOcc({ occurrenceDate: today, status: 'pending' })],
      goals: [],
    });
    const overdue = result.filter((item) => item.category === 'overdue_task');
    expect(overdue).toHaveLength(1);
    expect(overdue[0].body).toContain('13:30');
    expect(overdue[0].dedupeKey).toBe(`overdue_task:o1:${today}`);
  });

  it('does not fire a daily overdue notification before its report deadline', () => {
    const task = baseTask({
      kind: 'daily',
      recurrence: { kind: 'daily', dailyDueTime: '14:01' },
    });
    const result = buildDueNotifications({
      now: new Date('2026-12-27T14:00:00+07:00'),
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '23:00',
      wakeUp: noWakeUp,
      tasks: [task],
      occurrences: [baseOcc({ occurrenceDate: '2026-12-27', status: 'pending' })],
      goals: [],
    });
    expect(result.filter((item) => item.category === 'overdue_task')).toHaveLength(0);
  });

  it('does not fire upcoming_task when the task has notifications disabled', () => {
    const now = new Date();
    const soon = new Date(now.getTime() + 5 * 60000).toISOString();
    const task = baseTask({ notification: { enabled: false } });
    const result = buildDueNotifications({
      now,
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '21:30',
      wakeUp: noWakeUp,
      tasks: [task],
      occurrences: [baseOcc({ scheduledStart: soon })],
      goals: [],
    });
    expect(result.filter((r) => r.category === 'upcoming_task')).toHaveLength(0);
  });

  it('fires overdue_task for a pending occurrence whose date has passed', () => {
    const today = todayISODate(TZ);
    const yesterday = addDaysISO(today, -1);
    const task = baseTask();
    const occ = baseOcc({ occurrenceDate: yesterday, status: 'pending' });
    const result = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '21:30',
      wakeUp: noWakeUp,
      tasks: [task],
      occurrences: [occ],
      goals: [],
    });
    const overdue = result.filter((r) => r.category === 'overdue_task');
    expect(overdue).toHaveLength(1);
    expect(overdue[0].dedupeKey).toBe(`overdue_task:o1:${today}`);
  });

  it('fires daily_review and unconfirmed_tasks only once the review time has arrived', () => {
    const base = {
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs(),
      wakeUp: noWakeUp,
      tasks: [baseTask()],
      occurrences: [baseOcc({ status: 'pending' })],
      goals: [],
    };
    const before = buildDueNotifications({ ...base, dailyReviewTime: '23:59' });
    expect(before.filter((r) => r.category === 'daily_review')).toHaveLength(0);
    expect(before.filter((r) => r.category === 'unconfirmed_tasks')).toHaveLength(0);

    const after = buildDueNotifications({ ...base, dailyReviewTime: '00:00' });
    expect(after.filter((r) => r.category === 'daily_review')).toHaveLength(1);
    expect(after.filter((r) => r.category === 'unconfirmed_tasks')).toHaveLength(1);
  });

  it('does not fire unconfirmed_tasks once everything today is resolved', () => {
    const result = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '00:00',
      wakeUp: noWakeUp,
      tasks: [baseTask()],
      occurrences: [baseOcc({ status: 'completed' })],
      goals: [],
    });
    expect(result.filter((r) => r.category === 'unconfirmed_tasks')).toHaveLength(0);
  });

  it('fires wake_up once the expected time has passed and not yet confirmed, never after confirmation', () => {
    const resultDue = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '21:30',
      wakeUp: { enabled: true, expectedTime: '00:00', confirmedToday: false },
      tasks: [],
      occurrences: [],
      goals: [],
    });
    expect(resultDue.filter((r) => r.category === 'wake_up')).toHaveLength(1);

    const resultConfirmed = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '21:30',
      wakeUp: { enabled: true, expectedTime: '00:00', confirmedToday: true },
      tasks: [],
      occurrences: [],
      goals: [],
    });
    expect(resultConfirmed.filter((r) => r.category === 'wake_up')).toHaveLength(0);
  });

  it('fires goal_reminder only for active goals with remindDaily set', () => {
    const goals = [
      baseGoal({ id: 'g-on', remindDaily: true }),
      baseGoal({ id: 'g-off', remindDaily: false }),
      baseGoal({ id: 'g-done', remindDaily: true, status: 'completed' }),
    ];
    const result = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '21:30',
      wakeUp: noWakeUp,
      tasks: [],
      occurrences: [],
      goals,
    });
    const reminders = result.filter((r) => r.category === 'goal_reminder');
    expect(reminders).toHaveLength(1);
    expect(reminders[0].relatedEntityId).toBe('g-on');
  });

  it(`fires goal_deadline from ${GOAL_DEADLINE_WARNING_DAYS} days out, and keeps firing once overdue`, () => {
    const today = todayISODate(TZ);
    const soon = addDaysISO(today, GOAL_DEADLINE_WARNING_DAYS);
    const tooFar = addDaysISO(today, GOAL_DEADLINE_WARNING_DAYS + 5);
    const overdue = addDaysISO(today, -2);
    const goals = [
      baseGoal({ id: 'g-soon', dueDate: soon }),
      baseGoal({ id: 'g-far', dueDate: tooFar }),
      baseGoal({ id: 'g-overdue', dueDate: overdue }),
    ];
    const result = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '21:30',
      wakeUp: noWakeUp,
      tasks: [],
      occurrences: [],
      goals,
    });
    const deadlines = result.filter((r) => r.category === 'goal_deadline').map((r) => r.relatedEntityId);
    expect(deadlines).toContain('g-soon');
    expect(deadlines).toContain('g-overdue');
    expect(deadlines).not.toContain('g-far');
  });

  it('fires weekly_summary only on Sunday (the last day of the Monday-start week), after review time', () => {
    // 2026-01-04 is a Sunday and 2026-01-05 is a Monday in every timezone —
    // fixed dates so this test never depends on which day it happens to run.
    const sunday = new Date('2026-01-04T10:00:00+07:00');
    const monday = new Date('2026-01-05T10:00:00+07:00');
    const paramsFor = (now: Date) => ({
      now,
      timezone: TZ,
      prefs: basePrefs(),
      dailyReviewTime: '00:00',
      wakeUp: noWakeUp,
      tasks: [],
      occurrences: [],
      goals: [],
    });
    expect(buildDueNotifications(paramsFor(sunday)).filter((r) => r.category === 'weekly_summary')).toHaveLength(1);
    expect(buildDueNotifications(paramsFor(monday)).filter((r) => r.category === 'weekly_summary')).toHaveLength(0);
  });

  it('respects a disabled category even when its other conditions are met', () => {
    const today = todayISODate(TZ);
    const yesterday = addDaysISO(today, -1);
    const result = buildDueNotifications({
      now: new Date(),
      timezone: TZ,
      prefs: basePrefs({
        categories: { ...basePrefs().categories, overdue_task: false },
      }),
      dailyReviewTime: '21:30',
      wakeUp: noWakeUp,
      tasks: [baseTask()],
      occurrences: [baseOcc({ occurrenceDate: yesterday })],
      goals: [],
    });
    expect(result.filter((r) => r.category === 'overdue_task')).toHaveLength(0);
  });
});
