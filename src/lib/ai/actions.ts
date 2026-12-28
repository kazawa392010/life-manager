// ===========================================================================
// AI action allowlist + structural validation (feature_8_ai_assistant /
// ai_action_security).
//
// This is the ONE place the set of actions the AI may return is defined,
// and the ONE place each action's payload shape is validated. Both the
// Cloudflare Pages Function (server side, validates raw model JSON before it
// reaches the client) and the frontend assistant feature re-validate against
// this exact module, so the two sides cannot silently drift out of sync.
//
// The model's output is NEVER trusted as-is: `validateAiAction` is the only
// way a raw object coming back from Groq is allowed to become an `AiAction`
// the rest of the app can apply. Anything that fails validation is turned
// into an `AiActionRejection` and is never executed.
// ===========================================================================

import { ALLOWED_AI_ACTIONS, type AiAction, type AiActionRejection, type AiActionType } from '../../types';

export { ALLOWED_AI_ACTIONS };
export type { AiAction, AiActionRejection, AiActionType };

export const MAX_AI_ACTIONS_PER_RESPONSE = 5;
export const MAX_SCHEDULE_TASKS_PER_ACTION = 5;

const TASK_KINDS = ['one_off', 'daily', 'weekly', 'custom_days', 'date_range'] as const;
const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
const GOAL_TIMEFRAMES = ['short', 'medium', 'long'] as const;
const GOAL_STATUSES = ['active', 'completed', 'abandoned', 'overdue'] as const;

// ISO calendar date (YYYY-MM-DD), with real month/day validation.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// "HH:mm"
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; reason: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown, field: string, opts: { required?: boolean; max?: number } = {}): ValidationResult<string | undefined> {
  if (v === undefined || v === null) {
    return opts.required ? { ok: false, reason: `Thiếu trường bắt buộc "${field}".` } : { ok: true, value: undefined };
  }
  if (typeof v !== 'string') return { ok: false, reason: `Trường "${field}" phải là chuỗi ký tự.` };
  const trimmed = v.trim();
  if (opts.required && !trimmed) return { ok: false, reason: `Trường "${field}" không được để trống.` };
  if (opts.max && trimmed.length > opts.max) return { ok: false, reason: `Trường "${field}" quá dài (tối đa ${opts.max} ký tự).` };
  return { ok: true, value: trimmed || undefined };
}

function enumVal<T extends string>(v: unknown, field: string, allowed: readonly T[], opts: { required?: boolean } = {}): ValidationResult<T | undefined> {
  if (v === undefined || v === null) {
    return opts.required ? { ok: false, reason: `Thiếu trường bắt buộc "${field}".` } : { ok: true, value: undefined };
  }
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    return { ok: false, reason: `Trường "${field}" phải là một trong: ${allowed.join(', ')}.` };
  }
  return { ok: true, value: v as T };
}

function dateVal(v: unknown, field: string, opts: { required?: boolean } = {}): ValidationResult<string | undefined> {
  if (v === undefined || v === null) {
    return opts.required ? { ok: false, reason: `Thiếu trường bắt buộc "${field}".` } : { ok: true, value: undefined };
  }
  if (typeof v !== 'string' || !DATE_RE.test(v)) {
    return { ok: false, reason: `Trường "${field}" phải có định dạng YYYY-MM-DD.` };
  }
  const parsed = new Date(`${v}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== v) {
    return { ok: false, reason: `Trường "${field}" không phải ngày hợp lệ trên lịch.` };
  }
  return { ok: true, value: v };
}

function timeVal(v: unknown, field: string): ValidationResult<string | undefined> {
  if (v === undefined || v === null || v === '') return { ok: true, value: undefined };
  if (typeof v !== 'string' || !TIME_RE.test(v)) return { ok: false, reason: `Trường "${field}" phải có định dạng HH:mm.` };
  return { ok: true, value: v };
}

function numVal(v: unknown, field: string, opts: { min?: number; max?: number } = {}): ValidationResult<number | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (typeof v !== 'number' || !Number.isFinite(v)) return { ok: false, reason: `Trường "${field}" phải là số.` };
  if (opts.min !== undefined && v < opts.min) return { ok: false, reason: `Trường "${field}" phải ≥ ${opts.min}.` };
  if (opts.max !== undefined && v > opts.max) return { ok: false, reason: `Trường "${field}" phải ≤ ${opts.max}.` };
  return { ok: true, value: v };
}

function boolVal(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined;
}

function daysOfWeekVal(v: unknown, field: string): ValidationResult<number[] | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 6)) {
    return { ok: false, reason: `Trường "${field}" phải là mảng số nguyên 0-6 (0=Chủ nhật).` };
  }
  return { ok: true, value: [...new Set(v)].sort() as number[] };
}

/** Collects every error from a list of ValidationResults, or returns the
 * merged payload if all succeeded. Keeps each per-type validator below
 * short and declarative. */
function collect(entries: [string, ValidationResult<unknown>][]): ValidationResult<Record<string, unknown>> {
  const errors = entries.filter(([, r]) => !r.ok).map(([, r]) => (r as { ok: false; reason: string }).reason);
  if (errors.length > 0) return { ok: false, reason: errors[0] };
  const payload: Record<string, unknown> = {};
  for (const [key, r] of entries) {
    if (r.ok && r.value !== undefined) payload[key] = r.value;
  }
  return { ok: true, value: payload };
}

const MAX_TEXT = 4000; // generous cap for generate_report / review_productivity narrative text

type PayloadValidator = (payload: Record<string, unknown>) => ValidationResult<Record<string, unknown>>;

const PAYLOAD_VALIDATORS: Record<AiActionType, PayloadValidator> = {
  create_task: (p) =>
    collect([
      ['title', str(p.title, 'title', { required: true, max: 200 })],
      ['description', str(p.description, 'description', { max: 2000 })],
      ['category', str(p.category, 'category', { max: 60 })],
      ['priority', enumVal(p.priority, 'priority', PRIORITIES)],
      ['kind', enumVal(p.kind, 'kind', TASK_KINDS)],
      ['scheduledDate', dateVal(p.scheduledDate, 'scheduledDate')],
      ['startTime', timeVal(p.startTime, 'startTime')],
      ['endTime', timeVal(p.endTime, 'endTime')],
      ['estimatedDurationMinutes', numVal(p.estimatedDurationMinutes, 'estimatedDurationMinutes', { min: 0, max: 1440 })],
      ['dueDate', dateVal(p.dueDate, 'dueDate')],
      ['dailyDueTime', timeVal(p.dailyDueTime, 'dailyDueTime')],
      ['daysOfWeek', daysOfWeekVal(p.daysOfWeek, 'daysOfWeek')],
      ['rangeStart', dateVal(p.rangeStart, 'rangeStart')],
      ['rangeEnd', dateVal(p.rangeEnd, 'rangeEnd')],
      ['requiresEvidence', { ok: true, value: boolVal(p.requiresEvidence) }],
    ]),

  update_task: (p) => {
    const result = collect([
      ['taskId', str(p.taskId, 'taskId', { required: true })],
      ['title', str(p.title, 'title', { max: 200 })],
      ['description', str(p.description, 'description', { max: 2000 })],
      ['category', str(p.category, 'category', { max: 60 })],
      ['priority', enumVal(p.priority, 'priority', PRIORITIES)],
      ['dueDate', dateVal(p.dueDate, 'dueDate')],
      ['startTime', timeVal(p.startTime, 'startTime')],
      ['endTime', timeVal(p.endTime, 'endTime')],
    ]);
    if (!result.ok) return result;
    if (Object.keys(result.value).every((key) => key === 'taskId')) {
      return { ok: false, reason: 'Đề xuất cập nhật công việc không có trường nào thay đổi.' };
    }
    return result;
  },

  reschedule_task: (p) =>
    collect([
      ['occurrenceId', str(p.occurrenceId, 'occurrenceId', { required: true })],
      ['newDate', dateVal(p.newDate, 'newDate', { required: true })],
    ]),

  create_goal: (p) =>
    collect([
      ['title', str(p.title, 'title', { required: true, max: 200 })],
      ['description', str(p.description, 'description', { max: 2000 })],
      ['reason', str(p.reason, 'reason', { max: 1000 })],
      ['timeframe', enumVal(p.timeframe, 'timeframe', GOAL_TIMEFRAMES)],
      ['priority', enumVal(p.priority, 'priority', PRIORITIES)],
      ['dueDate', dateVal(p.dueDate, 'dueDate')],
      ['remindDaily', { ok: true, value: boolVal(p.remindDaily) }],
    ]),

  update_goal: (p) => {
    const result = collect([
      ['goalId', str(p.goalId, 'goalId', { required: true })],
      ['title', str(p.title, 'title', { max: 200 })],
      ['description', str(p.description, 'description', { max: 2000 })],
      ['reason', str(p.reason, 'reason', { max: 1000 })],
      ['priority', enumVal(p.priority, 'priority', PRIORITIES)],
      ['dueDate', dateVal(p.dueDate, 'dueDate')],
      ['status', enumVal(p.status, 'status', GOAL_STATUSES)],
    ]);
    if (!result.ok) return result;
    if (Object.keys(result.value).every((key) => key === 'goalId')) {
      return { ok: false, reason: 'Đề xuất cập nhật mục tiêu không có trường nào thay đổi.' };
    }
    return result;
  },

  create_milestone: (p) =>
    collect([
      ['goalId', str(p.goalId, 'goalId', { required: true })],
      ['title', str(p.title, 'title', { required: true, max: 200 })],
      ['targetDate', dateVal(p.targetDate, 'targetDate')],
    ]),

  create_schedule: (p) => {
    if (!Array.isArray(p.tasks) || p.tasks.length === 0) {
      return { ok: false, reason: 'Trường "tasks" phải là một mảng không rỗng các công việc đề xuất.' };
    }
    if (p.tasks.length > MAX_SCHEDULE_TASKS_PER_ACTION) {
      return { ok: false, reason: `Mỗi lượt chỉ có thể đề xuất tối đa ${MAX_SCHEDULE_TASKS_PER_ACTION} công việc; hãy chia lịch thành các nhóm nhỏ.` };
    }
    const validatedTasks: Record<string, unknown>[] = [];
    for (const [i, raw] of p.tasks.entries()) {
      if (!isRecord(raw)) return { ok: false, reason: `Công việc thứ ${i + 1} trong lịch đề xuất không đúng định dạng.` };
      const result = PAYLOAD_VALIDATORS.create_task(raw);
      if (!result.ok) return { ok: false, reason: `Công việc thứ ${i + 1}: ${result.reason}` };
      validatedTasks.push(result.value);
    }
    return { ok: true, value: { tasks: validatedTasks } };
  },

  generate_report: (p) => collect([['text', str(p.text, 'text', { required: true, max: MAX_TEXT })]]),

  review_productivity: (p) => collect([['text', str(p.text, 'text', { required: true, max: MAX_TEXT })]]),
};

const DEFAULT_SUMMARY: Record<AiActionType, string> = {
  create_task: 'Tạo công việc mới',
  update_task: 'Cập nhật công việc',
  reschedule_task: 'Dời lịch công việc',
  create_goal: 'Tạo mục tiêu mới',
  update_goal: 'Cập nhật mục tiêu',
  create_milestone: 'Thêm cột mốc cho mục tiêu',
  create_schedule: 'Đề xuất lịch nhiều công việc',
  generate_report: 'Báo cáo phân tích',
  review_productivity: 'Nhận xét năng suất',
};

const MAX_SUMMARY = 300;

/**
 * The single entry point both the server and the client use to turn one
 * raw, untrusted object (as returned by the model, or re-checked from a
 * previously-stored action) into either a validated `AiAction` or a
 * reported `AiActionRejection`. Never throws.
 */
export function validateAiAction(raw: unknown): { action: AiAction } | { rejection: AiActionRejection } {
  if (!isRecord(raw)) {
    return { rejection: { type: 'unknown', reason: 'Hành động không đúng định dạng (không phải object).' } };
  }
  const type = raw.type;
  if (typeof type !== 'string' || !(ALLOWED_AI_ACTIONS as readonly string[]).includes(type)) {
    return {
      rejection: {
        type: typeof type === 'string' ? type : 'unknown',
        reason: 'Loại hành động không nằm trong danh sách cho phép (ALLOWED_AI_ACTIONS).',
      },
    };
  }
  const actionType = type as AiActionType;
  const payloadInput = isRecord(raw.payload) ? raw.payload : {};
  const result = PAYLOAD_VALIDATORS[actionType](payloadInput);
  if (!result.ok) return { rejection: { type: actionType, reason: result.reason } };

  const summaryResult = str(raw.summary, 'summary', { max: MAX_SUMMARY });
  const summary = summaryResult.ok && summaryResult.value ? summaryResult.value : DEFAULT_SUMMARY[actionType];

  return { action: { type: actionType, summary, payload: result.value } };
}

/** Validates a whole `actions` array from a model response, never throwing.
 * Order of `actions`/`rejections` in the output matches the input order. */
export function validateAiActionList(
  raw: unknown,
  maxActions = MAX_AI_ACTIONS_PER_RESPONSE,
): { actions: AiAction[]; rejections: AiActionRejection[] } {
  const list = Array.isArray(raw) ? raw : [];
  const actions: AiAction[] = [];
  const rejections: AiActionRejection[] = [];
  for (const [index, item] of list.entries()) {
    if (index >= maxActions) {
      rejections.push({
        type: 'unknown',
        reason: `Đã giới hạn ${maxActions} thao tác trong một lượt để đề xuất ngắn, dễ kiểm tra và thực hiện an toàn hơn.`,
      });
      break;
    }
    const result = validateAiAction(item);
    if ('action' in result) actions.push(result.action);
    else rejections.push(result.rejection);
  }
  return { actions, rejections };
}
