import { describe, expect, it } from 'vitest';
import { detectMotivationDip } from '../src/lib/motivationSignals';
import type { AnalyticsMetrics } from '../src/types';

function metrics(overrides: Partial<AnalyticsMetrics>): AnalyticsMetrics {
  return {
    totalTasks: 10,
    completedTasks: 8,
    notCompletedTasks: 1,
    skippedTasks: 1,
    completionRate: 0.8,
    postponeCount: 0,
    overdueCount: 0,
    dailyCompletionCounts: [],
    weeklyStabilityScore: 0.9,
    goalProgressAverage: 50,
    wakeUpConfirmRate: null,
    ...overrides,
  };
}

describe('detectMotivationDip', () => {
  it('does not flag a healthy week', () => {
    expect(detectMotivationDip(metrics({}))).toEqual({ dip: false, reason: null });
  });

  it('does not flag when there is too little data, even if the rate looks bad', () => {
    expect(detectMotivationDip(metrics({ totalTasks: 2, completedTasks: 0, completionRate: 0 }))).toEqual({
      dip: false,
      reason: null,
    });
  });

  it('flags many overdue tasks', () => {
    expect(detectMotivationDip(metrics({ overdueCount: 3 }))).toEqual({ dip: true, reason: 'many_overdue' });
  });

  it('flags a low completion rate combined with postpones/overdue', () => {
    expect(
      detectMotivationDip(metrics({ completionRate: 0.2, postponeCount: 1, overdueCount: 1, totalTasks: 10 })),
    ).toEqual({ dip: true, reason: 'low_completion' });
  });

  it('does not flag a low rate alone without postpones/overdue (could just be a light week)', () => {
    expect(detectMotivationDip(metrics({ completionRate: 0.2, postponeCount: 0, overdueCount: 0 }))).toEqual({
      dip: false,
      reason: null,
    });
  });

  it('flags instability when enough samples exist', () => {
    expect(detectMotivationDip(metrics({ totalTasks: 6, weeklyStabilityScore: 0.1 }))).toEqual({
      dip: true,
      reason: 'unstable',
    });
  });

  it('does not flag instability with too few samples', () => {
    expect(detectMotivationDip(metrics({ totalTasks: 4, weeklyStabilityScore: 0.1 }))).toEqual({
      dip: false,
      reason: null,
    });
  });
});
