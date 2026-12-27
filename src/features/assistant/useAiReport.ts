import { useCallback, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { buildAiContextSnapshot } from '../../lib/ai/context';
import { validateAiActionList } from '../../lib/ai/actions';
import { DEFAULT_TIMEZONE } from '../../lib/dates';
import type { AnalyticsMetrics, Goal, GoalMilestone, MotivationProfile, Task, TaskOccurrence } from '../../types';

export interface AiReportArgs {
  prompt: string;
  today: string;
  tasks: Task[];
  occurrences: TaskOccurrence[];
  goals: Goal[];
  milestonesByGoal: Record<string, GoalMilestone[]>;
  motivation: MotivationProfile | null;
  metrics: AnalyticsMetrics;
}

/** feature_7 — AI narrative report. A single request/response, no chat
 * history: asks for a `generate_report`/`review_productivity` action (the
 * only two read-only action types — see src/lib/ai/actions.ts) and shows
 * its `payload.text` directly. No approval step needed since nothing is
 * ever written. */
export function useAiReport() {
  const { dataClient, preferences } = useApp();
  const [report, setReport] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(
    async (args: AiReportArgs) => {
      setLoading(true);
      setError(null);
      try {
        const context = buildAiContextSnapshot({
          today: args.today,
          timezone: preferences?.timezone ?? DEFAULT_TIMEZONE,
          tasks: args.tasks,
          occurrences: args.occurrences,
          goals: args.goals,
          milestonesByGoal: args.milestonesByGoal,
          motivation: args.motivation,
          metrics7d: args.metrics,
        });

        const token = await dataClient.getAccessToken();
        if (!token) {
          throw new Error('Báo cáo AI cần phiên đăng nhập Supabase hợp lệ. Chế độ demo lưu dữ liệu trong trình duyệt không thể gọi AI từ máy chủ.');
        }
        const res = await fetch('/api/ai-assistant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ message: args.prompt, context, history: [] }),
        });

        let data: { reply?: unknown; actions?: unknown; error?: unknown } | null = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }

        if (!res.ok) {
          const serverMessage = data && typeof data.error === 'string' ? data.error : null;
          throw new Error(serverMessage ?? `Trợ lý AI gặp lỗi (mã ${res.status}).`);
        }

        const { actions } = validateAiActionList(data?.actions);
        const reportAction = actions.find((a) => a.type === 'generate_report' || a.type === 'review_productivity');
        const text =
          reportAction && typeof reportAction.payload.text === 'string'
            ? reportAction.payload.text
            : typeof data?.reply === 'string' && data.reply.trim()
              ? data.reply.trim()
              : null;

        if (!text) throw new Error('AI không trả về nội dung báo cáo hợp lệ. Vui lòng thử lại.');
        setReport(text);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setReport(null);
      } finally {
        setLoading(false);
      }
    },
    [dataClient, preferences?.timezone],
  );

  const reset = useCallback(() => {
    setReport(null);
    setError(null);
  }, []);

  return { report, loading, error, generate, reset };
}
