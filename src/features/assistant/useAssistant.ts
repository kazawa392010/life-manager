import { useCallback, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTaskBoard } from '../tasks/useTaskBoard';
import { useGoals } from '../goals/useGoals';
import { useMotivation } from '../motivation/useMotivation';
import { buildAiContextSnapshot, type AiContextSnapshot } from '../../lib/ai/context';
import { buildGoalCreateInput, buildGoalPatchFromPayload, buildTaskCreateInput, buildTaskPatchFromPayload } from '../../lib/ai/applyActions';
import { validateAiActionList } from '../../lib/ai/actions';
import { computeAnalytics } from '../../lib/analytics';
import { addDaysISO, DEFAULT_TIMEZONE, nowISO, todayISODate } from '../../lib/dates';
import { newId } from '../../lib/id';
import type { AiAction, AiChatMessage } from '../../types';

const MAX_HISTORY_SENT = 6;
const MAX_HISTORY_MESSAGE_LENGTH = 1000;

export function useAssistant() {
  const { dataClient, user, preferences } = useApp();
  const taskBoard = useTaskBoard();
  const goalsState = useGoals();
  const motivation = useMotivation();

  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tz = preferences?.timezone ?? DEFAULT_TIMEZONE;

  const applyAction = useCallback(
    async (messageId: string, actionIndex: number, action: AiAction) => {
      if (!user) return;
      let status: 'applied' | 'error' = 'applied';
      let message = '';
      let scheduleCreated = 0;
      const createdTaskIds: string[] = [];
      const scheduleTotal = action.type === 'create_schedule' && Array.isArray(action.payload.tasks)
        ? action.payload.tasks.length
        : 0;

      try {
        switch (action.type) {
          case 'create_task': {
            const created = await taskBoard.createTask(buildTaskCreateInput(action.payload, user.id, tz));
            if (!created.id) throw new Error('Database không trả về ID của công việc vừa tạo.');
            createdTaskIds.push(created.id);
            message = `Đã lưu "${created.title}" vào danh sách công việc.`;
            break;
          }
          case 'update_task': {
            const taskId = String(action.payload.taskId ?? '');
            if (!taskId) throw new Error('Thiếu taskId trong đề xuất.');
            const patch = buildTaskPatchFromPayload(action.payload);
            if (Object.keys(patch).length === 0) throw new Error('Đề xuất không chứa thay đổi nào cho công việc.');
            const updated = await taskBoard.updateTask(taskId, patch);
            if (updated.id !== taskId) throw new Error('Không xác minh được bản ghi công việc sau khi cập nhật.');
            message = `Đã cập nhật công việc "${updated.title}".`;
            break;
          }
          case 'reschedule_task': {
            const occurrenceId = String(action.payload.occurrenceId ?? '');
            const newDate = String(action.payload.newDate ?? '');
            if (!occurrenceId || !newDate) throw new Error('Thiếu occurrenceId hoặc newDate trong đề xuất.');
            const updated = await taskBoard.rescheduleOccurrence(occurrenceId, newDate);
            if (updated.id !== occurrenceId) throw new Error('Không xác minh được lượt công việc sau khi dời lịch.');
            message = `Đã dời "${updated.occurrenceDate}" thành ngày thực hiện mới.`;
            break;
          }
          case 'create_goal': {
            const created = await goalsState.createGoal(buildGoalCreateInput(action.payload, user.id));
            if (!created.id) throw new Error('Database không trả về ID của mục tiêu vừa tạo.');
            message = `Đã lưu mục tiêu "${created.title}".`;
            break;
          }
          case 'update_goal': {
            const goalId = String(action.payload.goalId ?? '');
            if (!goalId) throw new Error('Thiếu goalId trong đề xuất.');
            const patch = buildGoalPatchFromPayload(action.payload);
            if (Object.keys(patch).length === 0) throw new Error('Đề xuất không chứa thay đổi nào cho mục tiêu.');
            const updated = await goalsState.updateGoal(goalId, patch);
            if (updated.id !== goalId) throw new Error('Không xác minh được bản ghi mục tiêu sau khi cập nhật.');
            message = `Đã cập nhật mục tiêu "${updated.title}".`;
            break;
          }
          case 'create_milestone': {
            const goalId = String(action.payload.goalId ?? '');
            const title = String(action.payload.title ?? '');
            if (!goalId || !title) throw new Error('Thiếu goalId hoặc title trong đề xuất.');
            const targetDate = typeof action.payload.targetDate === 'string' ? action.payload.targetDate : null;
            const created = await goalsState.addMilestone(goalId, title, targetDate);
            if (!created.id) throw new Error('Database không trả về ID của cột mốc vừa tạo.');
            message = `Đã thêm cột mốc "${created.title}".`;
            break;
          }
          case 'create_schedule': {
            const tasksPayload = Array.isArray(action.payload.tasks) ? (action.payload.tasks as Record<string, unknown>[]) : [];
            for (const t of tasksPayload) {
              const created = await taskBoard.createTask(buildTaskCreateInput(t, user.id, tz));
              if (!created.id) throw new Error(`Database không trả về ID cho công việc thứ ${scheduleCreated + 1}.`);
              createdTaskIds.push(created.id);
              scheduleCreated += 1;
            }
            message = `Đã tạo ${tasksPayload.length} công việc theo lịch đề xuất.`;
            break;
          }
          case 'generate_report':
          case 'review_productivity': {
            // Read-only — nothing to write. Treated as already "applied"
            // the moment it's shown; this branch exists so the UI can mark
            // it resolved if the user still taps a confirm affordance.
            message = 'Đây là nội dung chỉ để đọc — không có dữ liệu nào được ghi.';
            break;
          }
          default:
            throw new Error('Loại hành động không được hỗ trợ.');
        }

        // Audit logging is secondary: a failed log must not make a successful
        // task/goal write look failed and tempt a duplicate retry.
        try {
          await dataClient.logActivity({
            userId: user.id,
            source: 'ai',
            action: action.type,
            entityType: createdTaskIds.length > 0 ? 'task' : null,
            entityId: createdTaskIds[0] ?? null,
            details: {
              summary: action.summary,
              payload: action.payload,
              createdTaskIds,
            },
          });
        } catch {
          message += ' (Thao tác đã lưu, nhưng nhật ký hoạt động chưa cập nhật được.)';
        }
      } catch (e) {
        status = 'error';
        const errorMessage = e instanceof Error ? e.message : String(e);
        message = action.type === 'create_schedule' && scheduleCreated > 0
          ? `Đã tạo ${scheduleCreated}/${scheduleTotal} công việc trước khi gặp lỗi: ${errorMessage}`
          : errorMessage;
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, actionResults: { ...m.actionResults, [actionIndex]: { action, status, message } } }
            : m,
        ),
      );
    },
    [user, taskBoard, goalsState, dataClient, tz],
  );


  const buildContext = useCallback((): AiContextSnapshot => {
    const today = todayISODate(tz);
    const periodStart = addDaysISO(today, -6);
    const metrics7d = computeAnalytics(taskBoard.occurrences, goalsState.goals, periodStart, today);
    return buildAiContextSnapshot({
      today,
      timezone: tz,
      tasks: taskBoard.tasks,
      occurrences: taskBoard.occurrences,
      goals: goalsState.goals,
      milestonesByGoal: goalsState.milestonesByGoal,
      motivation: motivation.profile,
      metrics7d,
    });
  }, [tz, taskBoard.tasks, taskBoard.occurrences, goalsState.goals, goalsState.milestonesByGoal, motivation.profile]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!user || !text || sending) return;
      setError(null);

      const userMsg: AiChatMessage = { id: newId(), role: 'user', content: text, createdAt: nowISO() };
      const historyBase = [...messages, userMsg];
      setMessages(historyBase);
      setSending(true);

      try {
        const token = await dataClient.getAccessToken();
        if (!token) {
          throw new Error('Trợ lý AI cần phiên đăng nhập Supabase hợp lệ. Chế độ demo lưu dữ liệu trong trình duyệt không cấp token để gọi AI.');
        }
        const res = await fetch('/api/ai-assistant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            message: text,
            context: buildContext(),
            // The current message is already sent separately as "message".
            // Send only the last 6 prior messages (3 exchanges), trimmed.
            history: messages.slice(-MAX_HISTORY_SENT).map((m) => {
              const priorActions = m.role === 'assistant'
                ? (m.actions ?? []).map((action, index) => {
                    const payload = action.payload as Record<string, unknown>;
                    const taskTitles = Array.isArray(payload.tasks)
                      ? payload.tasks.flatMap((item) => {
                          if (typeof item !== 'object' || item === null) return [];
                          const title = (item as Record<string, unknown>).title;
                          return typeof title === 'string' ? [title] : [];
                        }).join(', ')
                      : '';
                    const detail = typeof payload.title === 'string'
                      ? payload.title
                      : taskTitles || (typeof payload.goalId === 'string' ? payload.goalId : action.summary);
                    const resultStatus = m.actionResults?.[index]?.status;
                    const status = resultStatus === 'applied'
                      ? 'đã áp dụng'
                      : resultStatus === 'error'
                        ? 'áp dụng thất bại'
                        : 'chưa xử lý';
                    return `[${status}] ${action.type}: ${detail}`;
                  }).join('; ')
                : '';
              const content = priorActions ? `${m.content}\n${priorActions}` : m.content;
              return {
                role: m.role,
                content: content.slice(-MAX_HISTORY_MESSAGE_LENGTH),
              };
            }),
          }),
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

        // Defense in depth: never trust the network response as-is, even
        // though the server already validated it — re-validate here too,
        // against the exact same allowlist (src/lib/ai/actions.ts).
        const { actions } = validateAiActionList(data?.actions);
        const replyText = typeof data?.reply === 'string' && data.reply.trim() ? data.reply.trim() : '(Không có nội dung trả lời.)';
        const hasWriteActions = actions.some(
          (action) => action.type !== 'generate_report' && action.type !== 'review_productivity',
        );

        const assistantMsg: AiChatMessage = {
          id: newId(),
          role: 'assistant',
          // The model's prose cannot certify persistence. The action card below
          // shows success only after the DataClient returns the saved row ID.
          content: hasWriteActions ? 'Mình đã nhận yêu cầu. Đang lưu các thay đổi vào dữ liệu của bạn…' : replyText,
          actions,
          createdAt: nowISO(),
        };
        setMessages((prev) => [...prev, assistantMsg]);

        // Execute every validated action immediately through the same DataClient
        // methods used by the normal UI. Each result is recorded in chat history.
        for (const [index, action] of actions.entries()) {
          await applyAction(assistantMsg.id, index, action);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setSending(false);
      }
    },
    [user, sending, messages, buildContext, dataClient, applyAction],
  );

  const dataLoading = useMemo(
    () => taskBoard.loading || goalsState.loading || motivation.loading,
    [taskBoard.loading, goalsState.loading, motivation.loading],
  );

  return {
    messages,
    sending,
    error,
    dataLoading,
    sendMessage,
    goals: goalsState.goals,
  };
}
