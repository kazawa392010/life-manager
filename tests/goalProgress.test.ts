import { describe, expect, it } from 'vitest';
import { calcGoalProgressPercent } from '../src/lib/goalProgress';
import type { GoalMilestone } from '../src/types';

function milestone(isDone: boolean): GoalMilestone {
  return {
    id: 'm',
    goalId: 'g',
    title: 'x',
    targetDate: null,
    isDone,
    completedAt: null,
    order: 0,
    createdAt: '',
    updatedAt: '',
  };
}

describe('calcGoalProgressPercent', () => {
  it('returns fallback percent when there are no milestones yet', () => {
    expect(calcGoalProgressPercent([], 40)).toBe(40);
  });

  it('computes percent of done milestones', () => {
    const milestones = [milestone(true), milestone(true), milestone(false), milestone(false)];
    expect(calcGoalProgressPercent(milestones, 0)).toBe(50);
  });

  it('is 100 when all milestones are done', () => {
    expect(calcGoalProgressPercent([milestone(true), milestone(true)], 0)).toBe(100);
  });

  it('is 0 when none are done', () => {
    expect(calcGoalProgressPercent([milestone(false), milestone(false)], 99)).toBe(0);
  });
});
