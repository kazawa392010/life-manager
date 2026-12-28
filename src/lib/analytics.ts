// ===========================================================================
// Pure analytics calculations. No AI here — every number is computed by
// code, as the spec requires ("Tất cả số liệu thống kê phải được tính bằng
// code"). The AI layer (Phase 2) only narrates numbers produced here; it
// never invents them.
// ===========================================================================

import type { AnalyticsMetrics, Goal, ISODate, TaskOccurrence } from '../types';
import { enumerateDatesISO } from './dates';

export function computeAnalytics(
  occurrences: TaskOccurrence[],
  goals: Goal[],
  periodStart: ISODate,
  periodEnd: ISODate,
  wakeUpLogs: { confirmedAt: string | null }[] = [],
): AnalyticsMetrics {
  const inPeriod = occurrences.filter(
    (o) => o.occurrenceDate >= periodStart && o.occurrenceDate <= periodEnd,
  );

  const totalTasks = inPeriod.length;
  const completedTasks = inPeriod.filter((o) => o.status === 'completed').length;
  const skippedTasks = inPeriod.filter((o) => o.status === 'skipped').length;
  const postponeCount = inPeriod.filter((o) => o.status === 'postponed').length;
  const overdueCount = inPeriod.filter(
    (o) => (o.status === 'pending' || o.status === 'in_progress') && o.occurrenceDate < periodEnd,
  ).length;
  const notCompletedTasks = totalTasks - completedTasks - skippedTasks;
  const completionRate = totalTasks === 0 ? 0 : completedTasks / totalTasks;

  const dailyCompletionCounts = enumerateDatesISO(periodStart, periodEnd).map((date) => {
    const dayOccs = inPeriod.filter((o) => o.occurrenceDate === date);
    return {
      date,
      planned: dayOccs.length,
      completed: dayOccs.filter((o) => o.status === 'completed').length,
    };
  });

  const dailyRates = dailyCompletionCounts
    .filter((d) => d.planned > 0)
    .map((d) => d.completed / d.planned);
  const weeklyStabilityScore = stabilityScore(dailyRates);

  const goalProgressAverage =
    goals.length === 0 ? 0 : Math.round(goals.reduce((sum, g) => sum + g.progressPercent, 0) / goals.length);

  const wakeUpConfirmRate =
    wakeUpLogs.length === 0 ? null : wakeUpLogs.filter((w) => w.confirmedAt).length / wakeUpLogs.length;

  return {
    totalTasks,
    completedTasks,
    notCompletedTasks,
    skippedTasks,
    completionRate,
    postponeCount,
    overdueCount,
    dailyCompletionCounts,
    weeklyStabilityScore,
    goalProgressAverage,
    wakeUpConfirmRate,
  };
}

/** 1 = perfectly consistent completion rate day to day, 0 = wildly erratic.
 * Derived from the (inverted, normalized) standard deviation of daily rates. */
function stabilityScore(rates: number[]): number {
  if (rates.length < 2) return rates.length === 1 ? 1 : 0;
  const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
  const variance = rates.reduce((a, b) => a + (b - mean) ** 2, 0) / rates.length;
  const stddev = Math.sqrt(variance);
  // Max possible stddev for values in [0,1] is 0.5 (half at 0, half at 1).
  return Math.max(0, Math.round((1 - stddev / 0.5) * 100) / 100);
}
