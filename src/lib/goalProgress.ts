import type { GoalMilestone } from '../types';

/** Pure milestone -> progress-percent calculation, shared by both the local
 * and Supabase data clients so the rule ("percent done, or unchanged if
 * there are no milestones yet") lives in exactly one place and is unit
 * testable without touching storage. */
export function calcGoalProgressPercent(milestones: GoalMilestone[], fallbackPercent: number): number {
  if (milestones.length === 0) return fallbackPercent;
  const done = milestones.filter((m) => m.isDone).length;
  return Math.round((done / milestones.length) * 100);
}
