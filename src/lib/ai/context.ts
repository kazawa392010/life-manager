// ===========================================================================
// Builds the bounded "context snapshot" sent to the AI backend.
//
// Why the frontend builds this (and the Netlify function never queries data
// itself): in local-demo mode there is no backend at all to query — the
// data only exists in this browser's localStorage. Building the snapshot
// here means the exact same request shape works for both backend modes, and
// the same DataClient methods (already tested in Phase 1) stay the single
// source of truth for the data — nothing is re-fetched or re-derived
// server-side.
//
// Every list here is capped so the prompt sent to Groq stays small and
// bounded regardless of how much history a user has accumulated. This is
// pure/deterministic and has unit tests (tests/aiContext.test.ts).
// ===========================================================================

import type {
  AnalyticsMetrics,
  Goal,
  GoalMilestone,
  MotivationProfile,
  Task,
  TaskOccurrence,
} from '../../types';
import { addDaysISO, compareISODate } from '../dates';

const MAX_TASKS = 20;
const MAX_OCCURRENCES = 24;
const MAX_GOALS = 10;
const MAX_MILESTONES_PER_GOAL = 5;
const MOTIVATION_FIELD_MAX = 200;

export interface AiContextTask {
  id: string;
  title: string;
  category: string;
  priority: Task['priority'];
  kind: Task['kind'];
  dueDate: string | null;
  dailyDueTime: string | null;
}

export interface AiContextOccurrence {
  id: string;
  taskId: string;
  title: string;
  date: string;
  status: TaskOccurrence['status'];
  priority: TaskOccurrence['priority'];
}

export interface AiContextGoal {
  id: string;
  title: string;
  timeframe: Goal['timeframe'];
  priority: Goal['priority'];
  status: Goal['status'];
  dueDate: string | null;
  progressPercent: number;
  milestones: { id: string; title: string; isDone: boolean }[];
}

export interface AiContextMotivation {
  ultimateDream: string;
  whoIWantToBecome: string;
  biggestGoal: string;
  reasonsToKeepGoing: string;
  coreValues: string;
  remindersToSelf: string;
}

export interface AiContextSnapshot {
  today: string;
  timezone: string;
  tasks: AiContextTask[];
  /** Occurrences from 7 days ago through 14 days ahead, so the AI can see
   * recent history + the near future without the prompt growing with the
   * user's entire lifetime of data. */
  occurrences: AiContextOccurrence[];
  goals: AiContextGoal[];
  motivation: AiContextMotivation | null;
  /** Already computed by src/lib/analytics.ts — the AI narrates these
   * numbers, it never invents or recomputes them. */
  metrics7d: AnalyticsMetrics;
}

function truncate(s: string, max: number): string {
  const t = s.trim();
  return t.length > max ? t.slice(0, max) + '…' : t;
}

export function buildAiContextSnapshot(args: {
  today: string;
  timezone: string;
  tasks: Task[];
  occurrences: TaskOccurrence[];
  goals: Goal[];
  milestonesByGoal: Record<string, GoalMilestone[]>;
  motivation: MotivationProfile | null;
  metrics7d: AnalyticsMetrics;
}): AiContextSnapshot {
  const { today, timezone, tasks, occurrences, goals, milestonesByGoal, motivation, metrics7d } = args;
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  const windowStart = addDaysISO(today, -7);
  const windowEnd = addDaysISO(today, 14);

  const occurrencesInWindow = occurrences
    .filter((o) => compareISODate(o.occurrenceDate, windowStart) >= 0 && compareISODate(o.occurrenceDate, windowEnd) <= 0)
    .sort((a, b) => compareISODate(a.occurrenceDate, b.occurrenceDate))
    .slice(0, MAX_OCCURRENCES)
    .map((o) => ({
      id: o.id,
      taskId: o.taskId,
      title: taskById.get(o.taskId)?.title ?? '(không rõ)',
      date: o.occurrenceDate,
      status: o.status,
      priority: o.priority,
    }));

  const contextTasks: AiContextTask[] = tasks.slice(0, MAX_TASKS).map((t) => ({
    id: t.id,
    title: t.title,
    category: t.category,
    priority: t.priority,
    kind: t.kind,
    dueDate: t.dueDate ?? null,
    dailyDueTime: t.recurrence.dailyDueTime ?? null,
  }));

  const activeGoalsFirst = [...goals].sort((a, b) => (a.status === 'active' ? -1 : 1) - (b.status === 'active' ? -1 : 1));
  const contextGoals: AiContextGoal[] = activeGoalsFirst.slice(0, MAX_GOALS).map((g) => ({
    id: g.id,
    title: g.title,
    timeframe: g.timeframe,
    priority: g.priority,
    status: g.status,
    dueDate: g.dueDate,
    progressPercent: g.progressPercent,
    milestones: (milestonesByGoal[g.id] ?? []).slice(0, MAX_MILESTONES_PER_GOAL).map((m) => ({
      id: m.id,
      title: m.title,
      isDone: m.isDone,
    })),
  }));

  const contextMotivation: AiContextMotivation | null = motivation
    ? {
        ultimateDream: truncate(motivation.ultimateDream, MOTIVATION_FIELD_MAX),
        whoIWantToBecome: truncate(motivation.whoIWantToBecome, MOTIVATION_FIELD_MAX),
        biggestGoal: truncate(motivation.biggestGoal, MOTIVATION_FIELD_MAX),
        reasonsToKeepGoing: truncate(motivation.reasonsToKeepGoing, MOTIVATION_FIELD_MAX),
        coreValues: truncate(motivation.coreValues, MOTIVATION_FIELD_MAX),
        remindersToSelf: truncate(motivation.remindersToSelf, MOTIVATION_FIELD_MAX),
      }
    : null;

  return {
    today,
    timezone,
    tasks: contextTasks,
    occurrences: occurrencesInWindow,
    goals: contextGoals,
    motivation: contextMotivation,
    metrics7d,
  };
}
