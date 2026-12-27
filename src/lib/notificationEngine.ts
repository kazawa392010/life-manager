// ===========================================================================
// feature_9_notification_system — deciding WHAT should be notified right now.
//
// This is a pure function: given the current instant and the data already
// loaded by the app (tasks, occurrences, goals, preferences), it returns the
// list of notifications that *should* exist at this moment. It never sends
// anything and never talks to a database — both the frontend hook
// (src/features/notifications/useNotifications.ts, for in-app + foreground
// browser notifications while the app is open) and the Cloudflare Pages
// scheduled function (functions/api/notify-scheduled.ts, invoked by the
// Cloudflare Cron Worker for Web Push while the app is closed) call this
// SAME module, so the two can never drift out
// of sync the way src/lib/recurrence.ts and the SQL RPC did (see
// PROJECT_STATUS.md "Nợ kỹ thuật" — that mistake is deliberately not
// repeated here).
//
// Every candidate carries a `dedupeKey`, unique per (user, logical event).
// The caller is responsible for actually writing it (via
// `DataClient.createNotificationIfAbsent`, which mirrors the
// `unique(user_id, dedupe_key)` constraint on `notifications`), so calling
// this function many times a day is always safe — it is naturally
// idempotent, never a source of duplicate notifications.
// ===========================================================================

import type { Goal, NotificationCategory, NotificationPreferences, Task, TaskOccurrence } from '../types';
import { minutesBetweenHHMM, timeHHMMInTimezone, toISODateInTimezone, weekRangeISO } from './dates';
import { effectiveStatus } from './occurrenceStatus';

export interface NotificationCandidate {
  category: NotificationCategory;
  title: string;
  body: string;
  relatedEntityId: string | null;
  dedupeKey: string;
}

export interface WakeUpContextForNotifications {
  enabled: boolean;
  expectedTime: string; // "HH:mm"
  confirmedToday: boolean;
}

export interface BuildDueNotificationsParams {
  now: Date;
  timezone: string;
  prefs: NotificationPreferences;
  dailyReviewTime: string; // "HH:mm"
  wakeUp: WakeUpContextForNotifications;
  tasks: Task[];
  occurrences: TaskOccurrence[];
  goals: Goal[];
}

/** A goal's deadline starts surfacing a notification this many days before
 * (and keeps surfacing once per day until) its due date. */
export const GOAL_DEADLINE_WARNING_DAYS = 3;

/** "Quiet hours" suppresses every category uniformly — the spec frames it as
 * a blanket do-not-disturb window, not a per-category setting. Handles a
 * window that wraps past midnight (e.g. 22:30 -> 07:00). */
export function isWithinQuietHours(nowHHMM: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  if (start === end) return false; // a zero-length window never counts as "quiet"
  const wraps = start > end;
  if (!wraps) return nowHHMM >= start && nowHHMM < end;
  return nowHHMM >= start || nowHHMM < end;
}

export function buildDueNotifications(params: BuildDueNotificationsParams): NotificationCandidate[] {
  const { now, timezone, prefs, dailyReviewTime, wakeUp, tasks, occurrences, goals } = params;
  if (!prefs.masterEnabled) return [];

  const today = toISODateInTimezone(now, timezone);
  const nowHHMM = timeHHMMInTimezone(now, timezone);
  if (isWithinQuietHours(nowHHMM, prefs.quietHoursStart, prefs.quietHoursEnd)) return [];

  const out: NotificationCandidate[] = [];
  const allow = (cat: NotificationCategory) => prefs.categories[cat] !== false;
  const tasksById = new Map(tasks.map((t) => [t.id, t]));

  // --- upcoming_task: fires once, inside the task's own remind-before window.
  if (allow('upcoming_task')) {
    for (const occ of occurrences) {
      if (occ.status !== 'pending' || occ.occurrenceDate !== today || !occ.scheduledStart) continue;
      const task = tasksById.get(occ.taskId);
      if (!task || !task.notification.enabled || !task.notification.remindBeforeMinutes) continue;
      const minutesUntilStart = (new Date(occ.scheduledStart).getTime() - now.getTime()) / 60000;
      if (minutesUntilStart >= 0 && minutesUntilStart <= task.notification.remindBeforeMinutes) {
        out.push({
          category: 'upcoming_task',
          title: 'Sắp đến giờ: ' + task.title,
          body: `Dự kiến bắt đầu lúc ${occ.scheduledStart.slice(11, 16)}.`,
          relatedEntityId: occ.id,
          dedupeKey: `upcoming_task:${occ.id}`,
        });
      }
    }
  }

  // --- overdue_task: once per day while a pending occurrence's date has passed.
  if (allow('overdue_task')) {
    for (const occ of occurrences) {
      const task = tasksById.get(occ.taskId);
      const deadlinePassedToday =
        occ.occurrenceDate === today &&
        (occ.status === 'pending' || occ.status === 'in_progress') &&
        Boolean(task?.recurrence.dailyDueTime) &&
        nowHHMM >= (task?.recurrence.dailyDueTime ?? '99:99');
      if (effectiveStatus(occ, today) !== 'overdue' && !deadlinePassedToday) continue;
      out.push({
        category: 'overdue_task',
        title: 'Công việc quá hạn: ' + (task?.title ?? 'Không rõ tên'),
        body: deadlinePassedToday
          ? `Đã quá giờ báo cáo hằng ngày (${task?.recurrence.dailyDueTime}).`
          : `Đã quá hạn từ ngày ${occ.occurrenceDate}.`,
        relatedEntityId: occ.id,
        dedupeKey: `overdue_task:${occ.id}:${today}`,
      });
    }
  }

  // --- daily_review: once per day, from the configured review time onward.
  if (allow('daily_review') && minutesBetweenHHMM(dailyReviewTime, nowHHMM) >= 0) {
    out.push({
      category: 'daily_review',
      title: 'Đã đến giờ tổng kết ngày',
      body: 'Hãy dành vài phút xem lại những gì bạn đã làm hôm nay.',
      relatedEntityId: null,
      dedupeKey: `daily_review:${today}`,
    });
  }

  // --- unconfirmed_tasks: once per day, once review time has arrived and
  // at least one of today's occurrences still has no user decision recorded.
  if (allow('unconfirmed_tasks') && minutesBetweenHHMM(dailyReviewTime, nowHHMM) >= 0) {
    const stillUnconfirmed = occurrences.some(
      (o) => o.occurrenceDate === today && (o.status === 'pending' || o.status === 'in_progress'),
    );
    if (stillUnconfirmed) {
      out.push({
        category: 'unconfirmed_tasks',
        title: 'Còn công việc chưa xác nhận hôm nay',
        body: 'Mở phần Tổng kết cuối ngày để xác nhận từng công việc.',
        relatedEntityId: null,
        dedupeKey: `unconfirmed_tasks:${today}`,
      });
    }
  }

  // --- wake_up: once per day, from the expected wake-up time onward, until confirmed.
  if (allow('wake_up') && wakeUp.enabled && !wakeUp.confirmedToday && minutesBetweenHHMM(wakeUp.expectedTime, nowHHMM) >= 0) {
    out.push({
      category: 'wake_up',
      title: 'Xác nhận thức dậy',
      body: 'Đã đến giờ thức dậy bạn đặt. Hãy mở ứng dụng để xác nhận.',
      relatedEntityId: null,
      dedupeKey: `wake_up:${today}`,
    });
  }

  for (const goal of goals) {
    if (goal.status !== 'active') continue;

    // --- goal_reminder: once per day, for goals the user asked to be reminded about daily.
    if (allow('goal_reminder') && goal.remindDaily) {
      out.push({
        category: 'goal_reminder',
        title: 'Nhắc nhở mục tiêu: ' + goal.title,
        body: goal.reason ? `Lý do bạn đặt mục tiêu này: ${goal.reason}` : 'Hôm nay bạn đã làm gì cho mục tiêu này chưa?',
        relatedEntityId: goal.id,
        dedupeKey: `goal_reminder:${goal.id}:${today}`,
      });
    }

    // --- goal_deadline: once per day, starting GOAL_DEADLINE_WARNING_DAYS
    // before the due date, and every day it remains overdue.
    if (allow('goal_deadline') && goal.dueDate) {
      const daysUntilDue = daysDiff(today, goal.dueDate);
      if (daysUntilDue <= GOAL_DEADLINE_WARNING_DAYS) {
        out.push({
          category: 'goal_deadline',
          title: daysUntilDue < 0 ? 'Mục tiêu đã quá hạn: ' + goal.title : 'Mục tiêu sắp đến hạn: ' + goal.title,
          body:
            daysUntilDue < 0
              ? `Đã quá hạn ${Math.abs(daysUntilDue)} ngày (hạn: ${goal.dueDate}).`
              : daysUntilDue === 0
                ? 'Hôm nay là hạn hoàn thành.'
                : `Còn ${daysUntilDue} ngày nữa là đến hạn (${goal.dueDate}).`,
          relatedEntityId: goal.id,
          dedupeKey: `goal_deadline:${goal.id}:${today}`,
        });
      }
    }
  }

  // --- weekly_summary: once per week, on Sunday from review time onward.
  if (allow('weekly_summary') && minutesBetweenHHMM(dailyReviewTime, nowHHMM) >= 0) {
    const [weekStart, weekEnd] = weekRangeISO(today, timezone);
    if (today === weekEnd) {
      out.push({
        category: 'weekly_summary',
        title: 'Tổng kết tuần đã sẵn sàng',
        body: 'Xem lại tiến độ cả tuần của bạn trong trang Phân tích.',
        relatedEntityId: null,
        dedupeKey: `weekly_summary:${weekStart}`,
      });
    }
  }

  return out;
}

function daysDiff(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}
