import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { DailyCheckin, TaskOccurrence } from '../../types';
import { todayISODate } from '../../lib/dates';
import { useAutoRefresh } from '../../lib/useAutoRefresh';

export function useCheckinHistory(limit = 60) {
  const { dataClient, user } = useApp();
  const [history, setHistory] = useState<DailyCheckin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setHistory(await dataClient.listCheckinHistory(user.id, limit));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [dataClient, user, limit]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useAutoRefresh(refresh);

  return { history, loading, error, refresh };
}

export function buildCheckinSummary(
  userId: string,
  dateISO: string,
  todaysOccurrences: TaskOccurrence[],
  decisions: Record<string, 'completed' | 'not_completed' | 'skipped' | 'postponed'>,
  noTaskCompleted: boolean,
  highlights: string,
  personalNote: string,
): Omit<DailyCheckin, 'id' | 'createdAt' | 'updatedAt'> {
  const totalPlanned = todaysOccurrences.length;
  const totalCompleted = todaysOccurrences.filter(
    (o) => o.status === 'completed' || decisions[o.id] === 'completed',
  ).length;
  const totalSkipped = todaysOccurrences.filter(
    (o) => o.status === 'skipped' || decisions[o.id] === 'skipped',
  ).length;
  const totalNotCompleted = totalPlanned - totalCompleted - totalSkipped;

  return {
    userId,
    checkinDate: dateISO,
    totalPlanned,
    totalCompleted,
    totalNotCompleted: Math.max(0, totalNotCompleted),
    totalSkipped,
    completionRate: totalPlanned === 0 ? 0 : totalCompleted / totalPlanned,
    noTaskCompleted,
    highlights,
    personalNote,
    entries: Object.entries(decisions).map(([occurrenceId, decision]) => ({ occurrenceId, decision })),
  };
}

export function defaultCheckinDate(tz?: string): string {
  return todayISODate(tz);
}
