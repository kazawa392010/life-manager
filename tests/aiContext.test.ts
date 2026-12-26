import { describe, expect, it } from 'vitest';
import { buildAiContextSnapshot } from '../src/lib/ai/context';
import type { AnalyticsMetrics, Goal, GoalMilestone, Task, TaskOccurrence } from '../src/types';
import { addDaysISO } from '../src/lib/dates';

function emptyMetrics(): AnalyticsMetrics {
  return {
    totalTasks: 0,
    completedTasks: 0,
    notCompletedTasks: 0,
    skippedTasks: 0,
    completionRate: 0,
    postponeCount: 0,
    overdueCount: 0,
    dailyCompletionCounts: [],
    weeklyStabilityScore: 0,
    goalProgressAverage: 0,
    wakeUpConfirmRate: null,
  };
}

function task(id: string, title: string): Task {
  return {
    id,
    userId: 'u1',
    title,
    description: '',
    category: '',
    priority: 'medium',
    kind: 'one_off',
    recurrence: { kind: 'one_off' },
    notification: { enabled: false },
    requiresEvidence: false,
    isArchived: false,
    createdAt: '',
    updatedAt: '',
  };
}

function occ(id: string, taskId: string, date: string): TaskOccurrence {
  return {
    id,
    taskId,
    userId: 'u1',
    occurrenceDate: date,
    status: 'pending',
    priority: 'medium',
    scheduledStart: null,
    scheduledEnd: null,
    actualStart: null,
    actualEnd: null,
    note: '',
    evidenceRequired: false,
    createdAt: '',
    updatedAt: '',
  };
}

const TODAY = '2026-12-19';

describe('buildAiContextSnapshot', () => {
  it('keeps occurrences within the -7d..+14d window and drops the rest', () => {
    const t = task('t1', 'Việc A');
    const occurrences = [
      occ('o1', 't1', addDaysISO(TODAY, -30)), // too old — dropped
      occ('o2', 't1', addDaysISO(TODAY, -3)), // kept
      occ('o3', 't1', TODAY), // kept
      occ('o4', 't1', addDaysISO(TODAY, 10)), // kept
      occ('o5', 't1', addDaysISO(TODAY, 40)), // too far ahead — dropped
    ];
    const snapshot = buildAiContextSnapshot({
      today: TODAY,
      timezone: 'Asia/Ho_Chi_Minh',
      tasks: [t],
      occurrences,
      goals: [],
      milestonesByGoal: {},
      motivation: null,
      metrics7d: emptyMetrics(),
    });
    expect(snapshot.occurrences.map((o) => o.id)).toEqual(['o2', 'o3', 'o4']);
  });

  it('resolves occurrence task titles from the tasks list', () => {
    const t = task('t1', 'Đọc sách');
    const snapshot = buildAiContextSnapshot({
      today: TODAY,
      timezone: 'Asia/Ho_Chi_Minh',
      tasks: [t],
      occurrences: [occ('o1', 't1', TODAY)],
      goals: [],
      milestonesByGoal: {},
      motivation: null,
      metrics7d: emptyMetrics(),
    });
    expect(snapshot.occurrences[0].title).toBe('Đọc sách');
  });

  it('caps tasks at 40 even if more are passed in', () => {
    const tasks = Array.from({ length: 60 }, (_, i) => task(`t${i}`, `Việc ${i}`));
    const snapshot = buildAiContextSnapshot({
      today: TODAY,
      timezone: 'Asia/Ho_Chi_Minh',
      tasks,
      occurrences: [],
      goals: [],
      milestonesByGoal: {},
      motivation: null,
      metrics7d: emptyMetrics(),
    });
    expect(snapshot.tasks.length).toBe(40);
  });

  it('truncates long motivation profile fields instead of sending them whole', () => {
    const longText = 'a'.repeat(1000);
    const snapshot = buildAiContextSnapshot({
      today: TODAY,
      timezone: 'Asia/Ho_Chi_Minh',
      tasks: [],
      occurrences: [],
      goals: [],
      milestonesByGoal: {},
      motivation: {
        userId: 'u1',
        ultimateDream: longText,
        whoIWantToBecome: '',
        biggestGoal: '',
        reasonsToKeepGoing: '',
        coreValues: '',
        remindersToSelf: '',
        updatedAt: '',
      },
      metrics7d: emptyMetrics(),
    });
    expect(snapshot.motivation).not.toBeNull();
    expect(snapshot.motivation!.ultimateDream.length).toBeLessThan(longText.length);
  });

  it('returns null motivation when none is passed', () => {
    const snapshot = buildAiContextSnapshot({
      today: TODAY,
      timezone: 'Asia/Ho_Chi_Minh',
      tasks: [],
      occurrences: [],
      goals: [],
      milestonesByGoal: {},
      motivation: null,
      metrics7d: emptyMetrics(),
    });
    expect(snapshot.motivation).toBeNull();
  });

  it('caps milestones per goal at 10 and sorts active goals first', () => {
    const goals: Goal[] = [
      {
        id: 'g_done',
        userId: 'u1',
        title: 'Xong rồi',
        description: '',
        reason: '',
        timeframe: 'short',
        priority: 'medium',
        dueDate: null,
        status: 'completed',
        progressPercent: 100,
        remindDaily: false,
        createdAt: '',
        updatedAt: '',
        completedAt: '',
      },
      {
        id: 'g_active',
        userId: 'u1',
        title: 'Đang làm',
        description: '',
        reason: '',
        timeframe: 'short',
        priority: 'medium',
        dueDate: null,
        status: 'active',
        progressPercent: 10,
        remindDaily: false,
        createdAt: '',
        updatedAt: '',
        completedAt: null,
      },
    ];
    const milestones: GoalMilestone[] = Array.from({ length: 15 }, (_, i) => ({
      id: `m${i}`,
      goalId: 'g_active',
      title: `Bước ${i}`,
      targetDate: null,
      isDone: false,
      completedAt: null,
      order: i,
      createdAt: '',
      updatedAt: '',
    }));
    const snapshot = buildAiContextSnapshot({
      today: TODAY,
      timezone: 'Asia/Ho_Chi_Minh',
      tasks: [],
      occurrences: [],
      goals,
      milestonesByGoal: { g_active: milestones },
      motivation: null,
      metrics7d: emptyMetrics(),
    });
    expect(snapshot.goals[0].id).toBe('g_active');
    expect(snapshot.goals[1].id).toBe('g_done');
    expect(snapshot.goals[0].milestones.length).toBe(10);
  });
});
