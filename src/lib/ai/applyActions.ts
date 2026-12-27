// ===========================================================================
// Turns a validated AiAction payload into the exact input shape the
// existing, already-tested DataClient methods expect. This is the only
// place AI output becomes a write — and it always goes through the same
// create/update methods a human clicking a form button would call, so
// recurrence generation, goal-progress calculation etc. are never
// duplicated for the AI path (see src/lib/ai/actions.ts header comment).
//
// Pure functions only — no dataClient calls here, so every fallback rule
// is unit-testable without mocking storage (tests/aiApplyActions.test.ts).
// ===========================================================================

import type { Goal, GoalTimeframe, Task, TaskKind, TaskPriority } from '../../types';
import { todayISODate } from '../dates';

type TaskCreateInput = Parameters<
  // Matches DataClient['createTask'] without importing the interface here
  // (keeps this module dependency-free of the dataClient layer).
  (task: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>) => unknown
>[0];

export function buildTaskCreateInput(
  payload: Record<string, unknown>,
  userId: string,
  timezone: string,
): TaskCreateInput {
  const today = todayISODate(timezone);
  let kind = (typeof payload.kind === 'string' ? payload.kind : 'one_off') as TaskKind;
  const daysOfWeek = Array.isArray(payload.daysOfWeek) ? (payload.daysOfWeek as number[]) : undefined;
  const rangeStart = typeof payload.rangeStart === 'string' ? payload.rangeStart : undefined;
  const rangeEnd = typeof payload.rangeEnd === 'string' ? payload.rangeEnd : undefined;
  let scheduledDate = typeof payload.scheduledDate === 'string' ? payload.scheduledDate : undefined;

  // The AI said "weekly"/"custom_days" but didn't say which days, or said
  // "date_range" without a range — rather than guess a pattern it never
  // specified, fall back to a single one-off task. Safer than silently
  // creating a recurring task on the wrong days.
  if ((kind === 'weekly' || kind === 'custom_days') && (!daysOfWeek || daysOfWeek.length === 0)) {
    kind = 'one_off';
  }
  if (kind === 'date_range' && (!rangeStart || !rangeEnd)) {
    kind = 'one_off';
  }
  if (kind === 'one_off' && !scheduledDate) {
    scheduledDate = today;
  }

  return {
    userId,
    title: (typeof payload.title === 'string' && payload.title.trim()) || 'Công việc mới (từ AI)',
    description: typeof payload.description === 'string' ? payload.description : '',
    category: typeof payload.category === 'string' ? payload.category : '',
    priority: (payload.priority as TaskPriority) ?? 'medium',
    kind,
    scheduledDate: kind === 'one_off' ? scheduledDate : undefined,
    startTime: typeof payload.startTime === 'string' ? payload.startTime : undefined,
    endTime: typeof payload.endTime === 'string' ? payload.endTime : undefined,
    estimatedDurationMinutes: typeof payload.estimatedDurationMinutes === 'number' ? payload.estimatedDurationMinutes : undefined,
    dueDate: typeof payload.dueDate === 'string' ? payload.dueDate : null,
    recurrence: {
      kind,
      daysOfWeek: kind === 'weekly' || kind === 'custom_days' ? daysOfWeek : undefined,
      rangeStart: kind === 'date_range' ? rangeStart : undefined,
      rangeEnd: kind === 'date_range' ? rangeEnd : undefined,
      recurrenceEndDate: null,
      dailyDueTime: kind === 'one_off' ? undefined : typeof payload.dailyDueTime === 'string' ? payload.dailyDueTime : undefined,
    },
    notification: { enabled: false },
    requiresEvidence: typeof payload.requiresEvidence === 'boolean' ? payload.requiresEvidence : false,
    isArchived: false,
  };
}

export function buildTaskPatchFromPayload(payload: Record<string, unknown>): Partial<Task> {
  const patch: Partial<Task> = {};
  if (typeof payload.title === 'string' && payload.title.trim()) patch.title = payload.title.trim();
  if (typeof payload.description === 'string') patch.description = payload.description;
  if (typeof payload.category === 'string') patch.category = payload.category;
  if (typeof payload.priority === 'string') patch.priority = payload.priority as TaskPriority;
  if (typeof payload.dueDate === 'string') patch.dueDate = payload.dueDate;
  if (typeof payload.startTime === 'string') patch.startTime = payload.startTime;
  if (typeof payload.endTime === 'string') patch.endTime = payload.endTime;
  return patch;
}

type GoalCreateInput = Parameters<
  (goal: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'progressPercent' | 'completedAt'>) => unknown
>[0];

export function buildGoalCreateInput(payload: Record<string, unknown>, userId: string): GoalCreateInput {
  return {
    userId,
    title: (typeof payload.title === 'string' && payload.title.trim()) || 'Mục tiêu mới (từ AI)',
    description: typeof payload.description === 'string' ? payload.description : '',
    reason: typeof payload.reason === 'string' ? payload.reason : '',
    timeframe: (payload.timeframe as GoalTimeframe) ?? 'medium',
    priority: (payload.priority as TaskPriority) ?? 'medium',
    dueDate: typeof payload.dueDate === 'string' ? payload.dueDate : null,
    status: 'active',
    remindDaily: typeof payload.remindDaily === 'boolean' ? payload.remindDaily : false,
  };
}

export function buildGoalPatchFromPayload(payload: Record<string, unknown>): Partial<Goal> {
  const patch: Partial<Goal> = {};
  if (typeof payload.title === 'string' && payload.title.trim()) patch.title = payload.title.trim();
  if (typeof payload.description === 'string') patch.description = payload.description;
  if (typeof payload.reason === 'string') patch.reason = payload.reason;
  if (typeof payload.priority === 'string') patch.priority = payload.priority as TaskPriority;
  if (typeof payload.dueDate === 'string') patch.dueDate = payload.dueDate;
  if (typeof payload.status === 'string') patch.status = payload.status as Goal['status'];
  return patch;
}

// Note: there is deliberately no buildMilestoneCreateInput here. Unlike
// tasks/goals, a milestone has no fallback rules worth a dedicated pure
// function — the assistant executor calls `useGoals().addMilestone(goalId,
// title, targetDate)` directly, which already computes `order` from the
// currently loaded milestones for that goal. Adding a second path here
// would just be an untested, unused duplicate.
