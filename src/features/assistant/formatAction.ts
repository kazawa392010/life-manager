import type { AiAction } from '../../types';

const PRIORITY_LABEL: Record<string, string> = {
  low: 'thấp',
  medium: 'trung bình',
  high: 'cao',
  urgent: 'khẩn cấp',
};

function s(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

/** One short descriptive line per action, shown under its summary in the
 * chat UI so the user knows roughly what they're approving without having
 * to inspect raw JSON. Deliberately terse — the full detail is still in
 * the payload, this is just a glanceable preview. */
export function describeActionPayload(action: AiAction): string {
  const p = action.payload;
  switch (action.type) {
    case 'create_task': {
      const parts = [s(p.category), typeof p.priority === 'string' ? `ưu tiên ${PRIORITY_LABEL[p.priority] ?? p.priority}` : undefined, s(p.scheduledDate) ?? s(p.dueDate)];
      return [s(p.title) ?? 'Công việc mới', ...parts.filter(Boolean)].join(' · ');
    }
    case 'update_task':
      return `Công việc #${String(p.taskId ?? '').slice(0, 8)}: ${[s(p.title), s(p.priority)].filter(Boolean).join(', ') || 'cập nhật thông tin'}`;
    case 'reschedule_task':
      return `Dời sang ngày ${s(p.newDate) ?? '?'}`;
    case 'create_goal':
      return [s(p.title) ?? 'Mục tiêu mới', s(p.timeframe), s(p.dueDate)].filter(Boolean).join(' · ');
    case 'update_goal':
      return `Mục tiêu #${String(p.goalId ?? '').slice(0, 8)}: ${[s(p.title), s(p.status)].filter(Boolean).join(', ') || 'cập nhật thông tin'}`;
    case 'create_milestone':
      return [s(p.title) ?? 'Cột mốc mới', s(p.targetDate)].filter(Boolean).join(' · ');
    case 'create_schedule': {
      const tasks = Array.isArray(p.tasks) ? p.tasks : [];
      return `${tasks.length} công việc: ${tasks
        .slice(0, 3)
        .map((t) => (typeof t === 'object' && t !== null ? s((t as Record<string, unknown>).title) : undefined))
        .filter(Boolean)
        .join(', ')}${tasks.length > 3 ? '…' : ''}`;
    }
    case 'generate_report':
    case 'review_productivity':
      return 'Nội dung chỉ để đọc, không ghi dữ liệu.';
    default:
      return '';
  }
}

/** Whether this action type writes data (and so needs explicit user
 * approval) vs. is purely a narrative the assistant is showing. */
export function actionRequiresApproval(action: AiAction): boolean {
  return action.type !== 'generate_report' && action.type !== 'review_productivity';
}
