import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { AnalyticsMetrics, AnalyticsReport } from '../../types';

/** feature_phase4_analytics_snapshots: the Analytics page already computes
 * `AnalyticsMetrics` live from occurrences every time it's viewed (see
 * computeAnalytics) — this hook additionally lets the user persist a
 * snapshot of one period into `analytics_reports` (schema already existed
 * since Phase 1), so they can compare periods later even if the underlying
 * occurrences/goals have since changed. */
export function useAnalyticsReports() {
  const { dataClient, user } = useApp();
  const [reports, setReports] = useState<AnalyticsReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setReports(await dataClient.listAnalyticsReports(user.id, 100));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [dataClient, user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function saveSnapshot(periodStart: string, periodEnd: string, metrics: AnalyticsMetrics, aiSummary: string | null) {
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      await dataClient.saveAnalyticsReport({ userId: user.id, periodStart, periodEnd, metrics, aiSummary });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  return { reports, loading, saving, error, saveSnapshot, refresh };
}
