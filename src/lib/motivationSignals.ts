// ===========================================================================
// feature_5_motivation_system — "AI chủ động dùng dữ liệu động lực khi phát
// hiện trì hoãn/mất động lực".
//
// This does NOT call the AI. It is a pure, free, instant heuristic over
// numbers already computed by src/lib/analytics.ts (never invents its own
// numbers), used to decide whether to show a banner suggesting the user
// open the assistant for encouragement. The actual encouragement text is
// only ever generated on request, when the user taps the banner — so this
// module never triggers a paid Groq call by itself.
// ===========================================================================

import type { AnalyticsMetrics } from '../types';

export type MotivationDipReason = 'low_completion' | 'unstable' | 'many_overdue';

export interface MotivationDipSignal {
  dip: boolean;
  reason: MotivationDipReason | null;
}

const MIN_SAMPLE_SIZE = 3;
const LOW_COMPLETION_THRESHOLD = 0.4;
const UNSTABLE_THRESHOLD = 0.3;
const MANY_OVERDUE_THRESHOLD = 3;

/**
 * Looks at a recent window of analytics metrics (the caller decides the
 * window — Today page uses the trailing 7 days) and flags a likely dip.
 * Deliberately conservative: too little data (fewer than MIN_SAMPLE_SIZE
 * planned tasks) never triggers a signal, since a quiet week isn't the same
 * as a struggling one.
 */
export function detectMotivationDip(metrics: AnalyticsMetrics): MotivationDipSignal {
  if (metrics.totalTasks < MIN_SAMPLE_SIZE) return { dip: false, reason: null };

  if (metrics.overdueCount >= MANY_OVERDUE_THRESHOLD) {
    return { dip: true, reason: 'many_overdue' };
  }
  if (metrics.completionRate < LOW_COMPLETION_THRESHOLD && metrics.postponeCount + metrics.overdueCount >= 2) {
    return { dip: true, reason: 'low_completion' };
  }
  if (metrics.totalTasks >= 5 && metrics.weeklyStabilityScore < UNSTABLE_THRESHOLD) {
    return { dip: true, reason: 'unstable' };
  }
  return { dip: false, reason: null };
}

export const MOTIVATION_DIP_MESSAGE: Record<MotivationDipReason, string> = {
  low_completion: 'Mấy ngày gần đây tỷ lệ hoàn thành của bạn khá thấp.',
  unstable: 'Nhịp độ hoàn thành công việc của bạn dao động khá thất thường gần đây.',
  many_overdue: 'Bạn đang có khá nhiều công việc quá hạn.',
};
