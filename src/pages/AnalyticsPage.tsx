import { useEffect, useMemo, useState } from 'react';
import { Bot, ChevronDown, ChevronUp, Loader2, Minus, Save, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTaskBoard } from '../features/tasks/useTaskBoard';
import { useGoals } from '../features/goals/useGoals';
import { useMotivation } from '../features/motivation/useMotivation';
import { useAiReport } from '../features/assistant/useAiReport';
import { useAnalyticsReports } from '../features/analytics/useAnalyticsReports';
import { computeAnalytics } from '../lib/analytics';
import { MiniBarChart } from '../features/analytics/MiniBarChart';
import { addDaysISO, formatHumanDate, formatHumanDateTime, todayISODate, weekRangeISO, monthRangeISO } from '../lib/dates';
import type { AnalyticsReport, WakeUpLog } from '../types';

type RangeKey = 'today' | '7d' | '30d' | 'week' | 'month';
const RANGE_LABEL: Record<RangeKey, string> = {
  today: 'Hôm nay',
  '7d': '7 ngày gần nhất',
  '30d': '30 ngày gần nhất',
  week: 'Tuần này',
  month: 'Tháng này',
};

export default function AnalyticsPage() {
  const { dataClient, user, preferences } = useApp();
  const { tasks, occurrences, loading: loadingTasks } = useTaskBoard(90, 31);
  const { goals, milestonesByGoal, loading: loadingGoals } = useGoals();
  const { profile: motivationProfile } = useMotivation();
  const { report, loading: reportLoading, error: reportError, generate: generateReport } = useAiReport();
  const { reports: savedReports, saving, saveSnapshot } = useAnalyticsReports();
  const [range, setRange] = useState<RangeKey>('7d');
  const [wakeUpLogs, setWakeUpLogs] = useState<WakeUpLog[]>([]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    dataClient
      .listWakeUpLogs(user.id, 400)
      .then((logs) => {
        if (!cancelled) setWakeUpLogs(logs);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [dataClient, user]);

  const today = todayISODate(preferences?.timezone);
  const [periodStart, periodEnd] = useMemo(() => {
    switch (range) {
      case 'today':
        return [today, today];
      case '7d':
        return [addDaysISO(today, -6), today];
      case '30d':
        return [addDaysISO(today, -29), today];
      case 'week':
        return weekRangeISO(today, preferences?.timezone);
      case 'month':
        return monthRangeISO(today);
    }
  }, [range, today, preferences?.timezone]);

  const wakeUpLogsInRange = useMemo(
    () => wakeUpLogs.filter((w) => w.logDate >= periodStart && w.logDate <= periodEnd),
    [wakeUpLogs, periodStart, periodEnd],
  );

  const metrics = useMemo(
    () => computeAnalytics(occurrences, goals, periodStart, periodEnd, wakeUpLogsInRange),
    [occurrences, goals, periodStart, periodEnd, wakeUpLogsInRange],
  );

  const loading = loadingTasks || loadingGoals;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">Phân tích</h1>
        <p className="text-sm text-muted">Mọi số liệu dưới đây được tính trực tiếp từ dữ liệu của bạn.</p>
      </header>

      <div className="tab-bar">
        {(Object.keys(RANGE_LABEL) as RangeKey[]).map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={`tab-btn ${range === r ? 'tab-btn-active' : ''}`}
          >
            {RANGE_LABEL[r]}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted">Đang tải...</p>
      ) : (
        <>
          <div className="analytics-metrics-grid">
            <StatCard label="Tổng công việc" value={metrics.totalTasks} />
            <StatCard label="Hoàn thành" value={metrics.completedTasks} accent="success" />
            <StatCard label="Tỷ lệ hoàn thành" value={`${Math.round(metrics.completionRate * 100)}%`} accent="accent" />
            <StatCard label="Quá hạn" value={metrics.overdueCount} accent="danger" />
            <StatCard label="Bỏ qua" value={metrics.skippedTasks} />
            <StatCard label="Đã hoãn" value={metrics.postponeCount} />
            <StatCard label="Độ ổn định" value={`${Math.round(metrics.weeklyStabilityScore * 100)}%`} />
            <StatCard label="Tiến độ mục tiêu TB" value={`${metrics.goalProgressAverage}%`} />
            {metrics.wakeUpConfirmRate !== null && (
              <StatCard label="Tỷ lệ xác nhận thức dậy" value={`${Math.round(metrics.wakeUpConfirmRate * 100)}%`} />
            )}
          </div>

          <div className="analytics-feature-grid">
          <div className="card min-w-0 p-4">
            <h2 className="mb-3 text-sm font-semibold text-muted">Hoàn thành theo ngày</h2>
            <MiniBarChart
              data={metrics.dailyCompletionCounts}
              labelKey="date"
              valueKeys={['planned', 'completed']}
              colors={['fill-surface2', 'fill-accent']}
            />
            <div className="mt-2 flex gap-4 text-xs text-muted">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-surface2" /> Kế hoạch
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-accent" /> Hoàn thành
              </span>
            </div>
          </div>

          <div className="card space-y-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Bot className="h-4 w-4 text-accent" /> Báo cáo AI
                </h2>
                <p className="text-xs text-muted">
                  AI chỉ tường thuật đúng các số liệu ở trên (đã tính bằng code), không tự bịa số.
                </p>
              </div>
              <button
                className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                disabled={reportLoading}
                onClick={() =>
                  generateReport({
                    prompt: `Hãy phân tích xu hướng và viết một báo cáo ngắn gọn, thân thiện về khoảng thời gian "${RANGE_LABEL[range]}" của tôi (nguyên nhân có thể có, điểm tốt, điều cần cải thiện, một gợi ý hành động cụ thể).`,
                    today,
                    tasks,
                    occurrences,
                    goals,
                    milestonesByGoal,
                    motivation: motivationProfile,
                    metrics,
                  })
                }
              >
                {reportLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {reportLoading ? 'Đang phân tích…' : 'Tạo báo cáo AI'}
              </button>
            </div>
            {reportError && <p className="text-xs text-danger">{reportError}</p>}
            {report && <div className="whitespace-pre-wrap rounded-xl bg-surface2/60 p-3 text-sm leading-relaxed">{report}</div>}
            <button
              className="btn-secondary w-full text-xs"
              disabled={saving}
              onClick={() => saveSnapshot(periodStart, periodEnd, metrics, report ?? null)}
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Lưu báo cáo của khoảng "{RANGE_LABEL[range]}" vào lịch sử
            </button>
          </div>

          </div>\n\n          <AnalyticsHistoryCard reports={savedReports} />
        </>
      )}
    </div>
  );
}

function AnalyticsHistoryCard({ reports }: { reports: AnalyticsReport[] }) {
  if (reports.length === 0) {
    return (
      <div className="card p-4 text-sm text-muted">
        Chưa có báo cáo nào được lưu. Bấm "Lưu báo cáo" ở trên để bắt đầu theo dõi xu hướng qua thời gian.
      </div>
    );
  }
  return (
    <div className="card space-y-3 p-4">
      <h2 className="text-sm font-semibold text-muted">Lịch sử báo cáo đã lưu ({reports.length})</h2>
      <div className="space-y-2">
        {reports.map((r, i) => {
          const prev = reports[i + 1]; // next item is older (sorted desc by periodEnd)
          const delta = prev ? r.metrics.completionRate - prev.metrics.completionRate : null;
          return (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface2/60 p-3 text-sm">
              <div className="min-w-0">
                <div className="font-medium">
                  {formatHumanDate(r.periodStart)} – {formatHumanDate(r.periodEnd)}
                </div>
                <div className="truncate text-xs text-muted">Lưu lúc {formatHumanDateTime(r.generatedAt)}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-right">
                <span className="font-semibold">{Math.round(r.metrics.completionRate * 100)}%</span>
                {delta !== null && (
                  <span
                    className={`flex items-center text-xs ${
                      delta > 0 ? 'text-success' : delta < 0 ? 'text-danger' : 'text-muted'
                    }`}
                  >
                    {delta > 0 ? <ChevronUp className="h-3.5 w-3.5" /> : delta < 0 ? <ChevronDown className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                    {Math.abs(Math.round(delta * 100))}%
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string | number; accent?: 'success' | 'danger' | 'accent' }) {
  const color = accent === 'success' ? 'text-success' : accent === 'danger' ? 'text-danger' : accent === 'accent' ? 'text-accent' : 'text-text';
  const wash =
    accent === 'success'
      ? 'bg-success/10'
      : accent === 'danger'
        ? 'bg-danger/10'
        : accent === 'accent'
          ? 'bg-accent/10'
          : 'bg-surface2/50';
  return (
    <div className="card overflow-hidden p-4 pt-5">
      <div className={`absolute inset-x-0 top-0 h-1.5 rounded-t-xl2 ${wash}`} />
      <div className={`text-2xl font-bold tracking-tight ${color}`}>{value}</div>
      <div className="mt-0.5 text-xs font-medium text-muted">{label}</div>
    </div>
  );
}
