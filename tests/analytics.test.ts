import { describe, expect, it } from 'vitest';
import { computeAnalytics } from '../src/lib/analytics';
import type { Goal, TaskOccurrence } from '../src/types';

function occ(date: string, status: TaskOccurrence['status']): TaskOccurrence {
  return {
    id: `${date}-${status}-${Math.random()}`,
    taskId: 't1',
    userId: 'u1',
    occurrenceDate: date,
    status,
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

describe('computeAnalytics', () => {
  it('computes totals and completion rate purely from the given occurrences, never inventing numbers', () => {
    const occurrences = [
      occ('2026-03-01', 'completed'),
      occ('2026-03-01', 'completed'),
      occ('2026-03-02', 'pending'),
      occ('2026-03-02', 'skipped'),
    ];
    const metrics = computeAnalytics(occurrences, [], '2026-03-01', '2026-03-02');
    expect(metrics.totalTasks).toBe(4);
    expect(metrics.completedTasks).toBe(2);
    expect(metrics.skippedTasks).toBe(1);
    expect(metrics.completionRate).toBeCloseTo(0.5);
  });

  it('ignores occurrences outside the requested period', () => {
    const occurrences = [occ('2026-01-01', 'completed'), occ('2026-03-01', 'completed')];
    const metrics = computeAnalytics(occurrences, [], '2026-03-01', '2026-03-01');
    expect(metrics.totalTasks).toBe(1);
  });

  it('returns 0 completion rate when there are no tasks in the period', () => {
    const metrics = computeAnalytics([], [], '2026-03-01', '2026-03-01');
    expect(metrics.totalTasks).toBe(0);
    expect(metrics.completionRate).toBe(0);
  });

  it('averages goal progress across provided goals', () => {
    const goals = [{ progressPercent: 50 } as Goal, { progressPercent: 100 } as Goal];
    const metrics = computeAnalytics([], goals, '2026-03-01', '2026-03-01');
    expect(metrics.goalProgressAverage).toBe(75);
  });

  it('weekly stability score is 1 for a perfectly consistent daily rate', () => {
    const occurrences = [
      occ('2026-03-01', 'completed'),
      occ('2026-03-02', 'completed'),
      occ('2026-03-03', 'completed'),
    ];
    const metrics = computeAnalytics(occurrences, [], '2026-03-01', '2026-03-03');
    expect(metrics.weeklyStabilityScore).toBe(1);
  });
});
