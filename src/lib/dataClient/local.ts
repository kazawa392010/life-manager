// ===========================================================================
// Local (demo/offline) DataClient implementation.
//
// Used automatically when VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
// are not configured, so the app is fully usable out of the box. Everything
// is persisted to this browser's localStorage only — see localStore.ts for
// the caveats, and AuthBanner.tsx for how that's surfaced to the user.
// ===========================================================================

import type {
  ActivityLogEntry,
  AnalyticsReport,
  AppNotification,
  AuthUser,
  DailyCheckin,
  ExportedUserData,
  Goal,
  GoalMilestone,
  MotivationImage,
  MotivationProfile,
  PushSubscriptionInput,
  Task,
  TaskEvidence,
  TaskOccurrence,
  UserPreferences,
  WakeUpLog,
} from '../../types';
import { newId } from '../id';
import { nowISO, compareISODate, DEFAULT_TIMEZONE, timeHHMMInTimezone, todayISODate } from '../dates';
import { isReportDeadlineClosed, reportDeadlineMessage } from '../occurrenceStatus';
import { datesForTask } from '../recurrence';
import { calcGoalProgressPercent } from '../goalProgress';
import {
  cacheBlobUrl,
  getCachedBlobUrl,
  localTable,
  readSingleton,
  revokeAllCachedBlobUrls,
  revokeCachedBlobUrl,
  writeSingleton,
} from './localStore';
import type { DataClient } from './types';

const T_TASKS = 'tasks';
const T_OCCURRENCES = 'occurrences';
const T_EVIDENCE = 'evidence';
const T_GOALS = 'goals';
const T_MILESTONES = 'milestones';
const T_MOTIVATION_IMAGES = 'motivationImages';
const T_CHECKINS = 'checkins';
const T_ACTIVITY = 'activityLogs';
const T_NOTIFICATIONS = 'notifications';
const T_PUSH_SUBSCRIPTIONS = 'pushSubscriptions';
const T_WAKEUP_LOGS = 'wakeUpLogs';
const T_ANALYTICS_REPORTS = 'analyticsReports';

/** Stable per-user key: re-uploading replaces the previous cached blob (see
 * cacheBlobUrl), so there is never more than one background blob leaked. */
function customBackgroundKey(userId: string): string {
  return `background/${userId}`;
}

interface LocalPushSubscriptionRow extends PushSubscriptionInput {
  id: string;
  userId: string;
  createdAt: string;
}

function defaultPreferences(userId: string): UserPreferences {
  return {
    userId,
    timezone: DEFAULT_TIMEZONE,
    colorMode: 'dark',
    theme: 'ocean',
    customBackground: null,
    dailyReviewTime: '21:30',
    wakeUp: {
      enabled: false,
      expectedTime: '06:30',
      confirmWindowMinutes: 30,
      challengeEnabled: false,
      challengeDifficulty: 'easy',
      snoozeAllowed: true,
    },
    notificationPrefs: {
      masterEnabled: true,
      quietHoursStart: '22:30',
      quietHoursEnd: '07:00',
      categories: {
        upcoming_task: true,
        overdue_task: true,
        daily_review: true,
        unconfirmed_tasks: true,
        wake_up: true,
        goal_reminder: true,
        goal_deadline: true,
        weekly_summary: true,
        ai_suggestion: true,
      },
    },
    updatedAt: nowISO(),
  };
}

function defaultMotivationProfile(userId: string): MotivationProfile {
  return {
    userId,
    ultimateDream: '',
    whoIWantToBecome: '',
    biggestGoal: '',
    reasonsToKeepGoing: '',
    coreValues: '',
    remindersToSelf: '',
    updatedAt: nowISO(),
  };
}

function currentUserKey() {
  return 'currentUser';
}

export class LocalDataClient implements DataClient {
  readonly mode = 'local' as const;

  // --- Auth -------------------------------------------------------------
  async getCurrentUser(): Promise<AuthUser | null> {
    return readSingleton<AuthUser | null>(currentUserKey(), null);
  }

  async getAccessToken(): Promise<string | null> {
    // Local-demo mode has no real auth session, so there is nothing to
    // hand the ai-assistant function to verify.
    return null;
  }

  async signInOrCreateLocalProfile(displayName: string, email?: string): Promise<AuthUser> {
    const existing = await this.getCurrentUser();
    if (existing) return existing;
    const user: AuthUser = {
      id: newId(),
      email: email ?? null,
      displayName: displayName || 'Bạn',
      createdAt: nowISO(),
    };
    writeSingleton(currentUserKey(), user);
    return user;
  }

  async signInWithPassword(): Promise<AuthUser> {
    throw new Error(
      'Chế độ demo (chưa kết nối Supabase) không hỗ trợ đăng nhập bằng tên đăng nhập/mật khẩu. Hãy dùng "Tiếp tục ở chế độ demo" hoặc cấu hình Supabase trong .env.local.',
    );
  }

  async signUpWithPassword(): Promise<AuthUser> {
    throw new Error(
      'Chế độ demo (chưa kết nối Supabase) không hỗ trợ đăng ký tài khoản thật. Hãy cấu hình Supabase để bật đăng nhập thật — xem DEPLOYMENT.md.',
    );
  }

  async signOut(): Promise<void> {
    writeSingleton(currentUserKey(), null);
  }

  // --- Preferences --------------------------------------------------------
  async getPreferences(userId: string): Promise<UserPreferences> {
    return readSingleton<UserPreferences>('prefs:' + userId, defaultPreferences(userId));
  }

  async updatePreferences(userId: string, patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const current = await this.getPreferences(userId);
    const next: UserPreferences = { ...current, ...patch, updatedAt: nowISO() };
    writeSingleton('prefs:' + userId, next);
    return next;
  }

  // --- Tasks ------------------------------------------------------------
  async listTasks(userId: string): Promise<Task[]> {
    return localTable.all<Task>(T_TASKS).filter((t) => t.userId === userId && !t.isArchived);
  }

  async createTask(task: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): Promise<Task> {
    const now = nowISO();
    const full: Task = { ...task, id: newId(), createdAt: now, updatedAt: now };
    return localTable.upsert(T_TASKS, full);
  }

  async updateTask(id: string, patch: Partial<Task>): Promise<Task> {
    const existing = localTable.get<Task>(T_TASKS, id);
    if (!existing) throw new Error('Không tìm thấy công việc để cập nhật.');
    const next: Task = { ...existing, ...patch, id, updatedAt: nowISO() };
    return localTable.upsert(T_TASKS, next);
  }

  async deleteTask(id: string): Promise<void> {
    // Soft-delete via archive so history (completed occurrences) stays intact.
    const existing = localTable.get<Task>(T_TASKS, id);
    if (existing) localTable.upsert(T_TASKS, { ...existing, isArchived: true, updatedAt: nowISO() });
  }

  async duplicateTask(id: string): Promise<Task> {
    const existing = localTable.get<Task>(T_TASKS, id);
    if (!existing) throw new Error('Không tìm thấy công việc để sao chép.');
    const now = nowISO();
    const copy: Task = {
      ...existing,
      id: newId(),
      title: existing.title + ' (bản sao)',
      createdAt: now,
      updatedAt: now,
    };
    return localTable.upsert(T_TASKS, copy);
  }

  // --- Occurrences --------------------------------------------------------
  async ensureAndListOccurrences(userId: string, startISO: string, endISO: string): Promise<TaskOccurrence[]> {
    const prefs = await this.getPreferences(userId);
    const tasks = await this.listTasks(userId);
    const existing = localTable.all<TaskOccurrence>(T_OCCURRENCES).filter((o) => o.userId === userId);
    const existingKey = new Set(existing.map((o) => o.taskId + '|' + (o.sourceOccurrenceDate ?? o.occurrenceDate)));

    const created: TaskOccurrence[] = [];
    for (const task of tasks) {
      const dates = datesForTask(task, startISO, endISO, prefs.timezone);
      for (const d of dates) {
        const key = task.id + '|' + d;
        if (existingKey.has(key)) continue;
        const now = nowISO();
        const occ: TaskOccurrence = {
          id: newId(),
          taskId: task.id,
          userId,
          occurrenceDate: d,
          sourceOccurrenceDate: d,
          reportDeadline: task.recurrence.dailyDueTime ?? null,
          status: 'pending',
          priority: task.priority,
          scheduledStart: task.startTime ? `${d}T${task.startTime}:00` : null,
          scheduledEnd: task.endTime ? `${d}T${task.endTime}:00` : null,
          actualStart: null,
          actualEnd: null,
          note: '',
          evidenceRequired: task.requiresEvidence,
          createdAt: now,
          updatedAt: now,
        };
        localTable.upsert(T_OCCURRENCES, occ);
        existingKey.add(key);
        created.push(occ);
      }
    }

    const all = localTable
      .all<TaskOccurrence>(T_OCCURRENCES)
      .filter(
        (o) =>
          o.userId === userId &&
          compareISODate(o.occurrenceDate, startISO) >= 0 &&
          compareISODate(o.occurrenceDate, endISO) <= 0,
      );
    return all;
  }

  async updateOccurrence(id: string, patch: Partial<TaskOccurrence>): Promise<TaskOccurrence> {
    const existing = localTable.get<TaskOccurrence>(T_OCCURRENCES, id);
    if (!existing) throw new Error('Không tìm thấy công việc trong ngày này.');

    if (patch.reportDeadline !== undefined && patch.reportDeadline !== existing.reportDeadline) {
      throw new Error('Hạn báo cáo của lượt công việc không thể thay đổi sau khi tạo.');
    }
    if (
      patch.sourceOccurrenceDate !== undefined &&
      patch.sourceOccurrenceDate !== (existing.sourceOccurrenceDate ?? existing.occurrenceDate)
    ) {
      throw new Error('Ngày gốc của lượt công việc không thể thay đổi sau khi tạo.');
    }
    if (
      (patch.taskId !== undefined && patch.taskId !== existing.taskId) ||
      (patch.userId !== undefined && patch.userId !== existing.userId)
    ) {
      throw new Error('Không thể chuyển lượt công việc sang mẫu hoặc tài khoản khác.');
    }
    const dateChanged = patch.occurrenceDate !== undefined && patch.occurrenceDate !== existing.occurrenceDate;
    const isForwardReschedule =
      dateChanged && patch.status === 'postponed' &&
      patch.occurrenceDate! > existing.occurrenceDate &&
      ['pending', 'in_progress', 'postponed'].includes(existing.status);
    if (dateChanged && !isForwardReschedule) {
      throw new Error('Chỉ được dời lượt công việc sang ngày sau bằng thao tác hoãn lịch.');
    }
    if (
      ['completed', 'skipped'].includes(existing.status) &&
      patch.status !== undefined && patch.status !== existing.status
    ) {
      throw new Error('Lượt công việc đã chốt kết quả và không thể thay đổi trạng thái.');
    }
    const reportStatuses = ['completed', 'skipped', 'postponed'];
    const openStatuses = ['pending', 'in_progress', 'postponed'];
    if (!isForwardReschedule && patch.status && reportStatuses.includes(patch.status) && openStatuses.includes(existing.status)) {
      const task = localTable.get<Task>(T_TASKS, existing.taskId);
      const preferences = await this.getPreferences(existing.userId);
      const timezone = preferences.timezone || DEFAULT_TIMEZONE;
      const reportDeadline = existing.reportDeadline !== undefined
        ? existing.reportDeadline ?? undefined
        : task?.recurrence.dailyDueTime;
      const now = new Date();
      if (isReportDeadlineClosed(
        existing.occurrenceDate,
        todayISODate(timezone),
        reportDeadline,
        timeHHMMInTimezone(now, timezone),
      )) {
        throw new Error(reportDeadlineMessage(reportDeadline));
      }
    }
    const next: TaskOccurrence = { ...existing, ...patch, id, updatedAt: nowISO() };
    return localTable.upsert(T_OCCURRENCES, next);
  }

  async rescheduleOccurrence(id: string, newDateISO: string): Promise<TaskOccurrence> {
    return this.updateOccurrence(id, { occurrenceDate: newDateISO, status: 'postponed' });
  }

  async listOccurrencesByIds(ids: string[]): Promise<TaskOccurrence[]> {
    const idSet = new Set(ids);
    return localTable.all<TaskOccurrence>(T_OCCURRENCES).filter((o) => idSet.has(o.id));
  }

  async listOccurrenceHistory(userId: string, beforeISO: string, limit = 200): Promise<TaskOccurrence[]> {
    return localTable
      .all<TaskOccurrence>(T_OCCURRENCES)
      .filter((o) => o.userId === userId && compareISODate(o.occurrenceDate, beforeISO) <= 0)
      .sort((a, b) => (a.occurrenceDate < b.occurrenceDate ? 1 : -1))
      .slice(0, limit);
  }

  // --- Evidence -----------------------------------------------------------
  async uploadEvidence(occurrenceId: string, userId: string, file: File, note: string): Promise<TaskEvidence> {
    validateImageFile(file);
    const id = newId();
    const key = `evidence/${occurrenceId}/${id}`;
    cacheBlobUrl(key, file);
    const evidence: TaskEvidence = {
      id,
      occurrenceId,
      userId,
      storagePath: key,
      mimeType: file.type,
      sizeBytes: file.size,
      note,
      createdAt: nowISO(),
    };
    return localTable.upsert(T_EVIDENCE, evidence);
  }

  async listEvidenceForOccurrence(occurrenceId: string): Promise<TaskEvidence[]> {
    return localTable.all<TaskEvidence>(T_EVIDENCE).filter((e) => e.occurrenceId === occurrenceId);
  }

  async getEvidenceUrl(evidence: TaskEvidence): Promise<string> {
    return getCachedBlobUrl(evidence.storagePath) ?? '';
  }

  // --- Goals --------------------------------------------------------------
  async listGoals(userId: string): Promise<Goal[]> {
    return localTable.all<Goal>(T_GOALS).filter((g) => g.userId === userId);
  }

  async createGoal(
    goal: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'progressPercent' | 'completedAt'>,
  ): Promise<Goal> {
    const now = nowISO();
    const full: Goal = { ...goal, id: newId(), progressPercent: 0, completedAt: null, createdAt: now, updatedAt: now };
    return localTable.upsert(T_GOALS, full);
  }

  async updateGoal(id: string, patch: Partial<Goal>): Promise<Goal> {
    const existing = localTable.get<Goal>(T_GOALS, id);
    if (!existing) throw new Error('Không tìm thấy mục tiêu để cập nhật.');
    const next: Goal = { ...existing, ...patch, id, updatedAt: nowISO() };
    return localTable.upsert(T_GOALS, next);
  }

  async deleteGoal(id: string): Promise<void> {
    localTable.remove(T_GOALS, id);
    const milestones = localTable.all<GoalMilestone>(T_MILESTONES).filter((m) => m.goalId === id);
    for (const m of milestones) localTable.remove(T_MILESTONES, m.id);
  }

  async listMilestones(goalId: string): Promise<GoalMilestone[]> {
    return localTable
      .all<GoalMilestone>(T_MILESTONES)
      .filter((m) => m.goalId === goalId)
      .sort((a, b) => a.order - b.order);
  }

  async createMilestone(milestone: Omit<GoalMilestone, 'id' | 'createdAt' | 'updatedAt'>): Promise<GoalMilestone> {
    const now = nowISO();
    const full: GoalMilestone = { ...milestone, id: newId(), createdAt: now, updatedAt: now };
    const saved = localTable.upsert(T_MILESTONES, full);
    await this.recalcGoalProgress(milestone.goalId);
    return saved;
  }

  async updateMilestone(id: string, patch: Partial<GoalMilestone>): Promise<GoalMilestone> {
    const existing = localTable.get<GoalMilestone>(T_MILESTONES, id);
    if (!existing) throw new Error('Không tìm thấy cột mốc để cập nhật.');
    const next: GoalMilestone = {
      ...existing,
      ...patch,
      id,
      completedAt: patch.isDone && !existing.isDone ? nowISO() : patch.isDone === false ? null : existing.completedAt,
      updatedAt: nowISO(),
    };
    const saved = localTable.upsert(T_MILESTONES, next);
    await this.recalcGoalProgress(existing.goalId);
    return saved;
  }

  async deleteMilestone(id: string): Promise<void> {
    const existing = localTable.get<GoalMilestone>(T_MILESTONES, id);
    localTable.remove(T_MILESTONES, id);
    if (existing) await this.recalcGoalProgress(existing.goalId);
  }

  private async recalcGoalProgress(goalId: string): Promise<void> {
    const milestones = await this.listMilestones(goalId);
    const goal = localTable.get<Goal>(T_GOALS, goalId);
    if (!goal) return;
    const percent = calcGoalProgressPercent(milestones, goal.progressPercent);
    localTable.upsert(T_GOALS, { ...goal, progressPercent: percent, updatedAt: nowISO() });
  }

  // --- Motivation -----------------------------------------------------
  async getMotivationProfile(userId: string): Promise<MotivationProfile> {
    return readSingleton<MotivationProfile>('motivation:' + userId, defaultMotivationProfile(userId));
  }

  async updateMotivationProfile(userId: string, patch: Partial<MotivationProfile>): Promise<MotivationProfile> {
    const current = await this.getMotivationProfile(userId);
    const next: MotivationProfile = { ...current, ...patch, updatedAt: nowISO() };
    writeSingleton('motivation:' + userId, next);
    return next;
  }

  async listMotivationImages(userId: string): Promise<MotivationImage[]> {
    return localTable.all<MotivationImage>(T_MOTIVATION_IMAGES).filter((m) => m.userId === userId);
  }

  async addMotivationImage(userId: string, file: File, caption: string): Promise<MotivationImage> {
    validateImageFile(file);
    const id = newId();
    const key = `motivation/${userId}/${id}`;
    cacheBlobUrl(key, file);
    const existingCount = (await this.listMotivationImages(userId)).length;
    const image: MotivationImage = {
      id,
      userId,
      storagePath: key,
      caption,
      positionX: 50,
      positionY: 50,
      width: 640,
      height: 480,
      zIndex: existingCount + 1,
      createdAt: nowISO(),
    };
    return localTable.upsert(T_MOTIVATION_IMAGES, image);
  }

  async updateMotivationImage(id: string, patch: Partial<MotivationImage>): Promise<MotivationImage> {
    const existing = localTable.get<MotivationImage>(T_MOTIVATION_IMAGES, id);
    if (!existing) throw new Error('Không tìm thấy ảnh.');
    const next = { ...existing, ...patch, id };
    return localTable.upsert(T_MOTIVATION_IMAGES, next);
  }

  async deleteMotivationImage(id: string): Promise<void> {
    localTable.remove(T_MOTIVATION_IMAGES, id);
  }

  async getMotivationImageUrl(image: MotivationImage): Promise<string> {
    return getCachedBlobUrl(image.storagePath) ?? '';
  }

  // --- Daily checkin ------------------------------------------------------
  async getCheckinForDate(userId: string, dateISO: string): Promise<DailyCheckin | null> {
    return (
      localTable.all<DailyCheckin>(T_CHECKINS).find((c) => c.userId === userId && c.checkinDate === dateISO) ?? null
    );
  }

  async saveCheckin(checkin: Omit<DailyCheckin, 'id' | 'createdAt' | 'updatedAt'>): Promise<DailyCheckin> {
    const existing = await this.getCheckinForDate(checkin.userId, checkin.checkinDate);
    const now = nowISO();
    const full: DailyCheckin = existing
      ? { ...existing, ...checkin, updatedAt: now }
      : { ...checkin, id: newId(), createdAt: now, updatedAt: now };
    return localTable.upsert(T_CHECKINS, full);
  }

  async listCheckinHistory(userId: string, limit = 60): Promise<DailyCheckin[]> {
    return localTable
      .all<DailyCheckin>(T_CHECKINS)
      .filter((c) => c.userId === userId)
      .sort((a, b) => (a.checkinDate < b.checkinDate ? 1 : -1))
      .slice(0, limit);
  }

  // --- Activity log (Phase 2) ----------------------------------------------
  async logActivity(entry: Omit<ActivityLogEntry, 'id' | 'createdAt'>): Promise<ActivityLogEntry> {
    const full: ActivityLogEntry = { ...entry, id: newId(), createdAt: nowISO() };
    return localTable.upsert(T_ACTIVITY, full);
  }

  async listActivity(userId: string, limit = 100): Promise<ActivityLogEntry[]> {
    return localTable
      .all<ActivityLogEntry>(T_ACTIVITY)
      .filter((a) => a.userId === userId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, limit);
  }

  // --- Notifications (Phase 3) ---------------------------------------------
  async listNotifications(userId: string, limit = 50): Promise<AppNotification[]> {
    return localTable
      .all<AppNotification>(T_NOTIFICATIONS)
      .filter((n) => n.userId === userId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, limit);
  }

  async createNotificationIfAbsent(
    input: Omit<AppNotification, 'id' | 'createdAt' | 'isRead'>,
  ): Promise<AppNotification | null> {
    const existing = localTable
      .all<AppNotification>(T_NOTIFICATIONS)
      .find((n) => n.userId === input.userId && n.dedupeKey === input.dedupeKey);
    if (existing) return null;
    const full: AppNotification = { ...input, id: newId(), isRead: false, createdAt: nowISO() };
    return localTable.upsert(T_NOTIFICATIONS, full);
  }

  async markNotificationRead(id: string): Promise<void> {
    const existing = localTable.get<AppNotification>(T_NOTIFICATIONS, id);
    if (existing) localTable.upsert(T_NOTIFICATIONS, { ...existing, isRead: true });
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const rows = localTable.all<AppNotification>(T_NOTIFICATIONS).map((n) =>
      n.userId === userId ? { ...n, isRead: true } : n,
    );
    localTable.replaceAll(T_NOTIFICATIONS, rows);
  }

  // --- Web Push subscriptions (Phase 3) ------------------------------------
  // Demo mode has no real push service to subscribe to — this still records
  // the subscription so Settings can show an accurate "đã đăng ký" state,
  // but see src/features/notifications/usePushSubscription.ts: the browser
  // subscribe() call itself only succeeds with a real VAPID key configured.
  async savePushSubscription(userId: string, subscription: PushSubscriptionInput): Promise<void> {
    const rows = localTable.all<LocalPushSubscriptionRow>(T_PUSH_SUBSCRIPTIONS).filter(
      (s) => s.endpoint !== subscription.endpoint,
    );
    rows.push({ id: newId(), userId, endpoint: subscription.endpoint, keys: subscription.keys, createdAt: nowISO() });
    localTable.replaceAll(T_PUSH_SUBSCRIPTIONS, rows);
  }

  async removePushSubscription(endpoint: string): Promise<void> {
    const rows = localTable
      .all<LocalPushSubscriptionRow>(T_PUSH_SUBSCRIPTIONS)
      .filter((s) => s.endpoint !== endpoint);
    localTable.replaceAll(T_PUSH_SUBSCRIPTIONS, rows);
  }

  // --- Wake-up log (Phase 3 / feature_6) ------------------------------------
  async getWakeUpLogForDate(userId: string, dateISO: string): Promise<WakeUpLog | null> {
    return (
      localTable.all<WakeUpLog>(T_WAKEUP_LOGS).find((w) => w.userId === userId && w.logDate === dateISO) ?? null
    );
  }

  async saveWakeUpLog(log: Omit<WakeUpLog, 'id' | 'createdAt'>): Promise<WakeUpLog> {
    const existing = await this.getWakeUpLogForDate(log.userId, log.logDate);
    const full: WakeUpLog = existing
      ? { ...existing, ...log }
      : { ...log, id: newId(), createdAt: nowISO() };
    return localTable.upsert(T_WAKEUP_LOGS, full);
  }

  async listWakeUpLogs(userId: string, limit = 60): Promise<WakeUpLog[]> {
    return localTable
      .all<WakeUpLog>(T_WAKEUP_LOGS)
      .filter((w) => w.userId === userId)
      .sort((a, b) => (a.logDate < b.logDate ? 1 : -1))
      .slice(0, limit);
  }

  // --- Custom background (Phase 4) ------------------------------------------
  async uploadCustomBackground(userId: string, file: File): Promise<string> {
    validateImageFile(file);
    const key = customBackgroundKey(userId);
    cacheBlobUrl(key, file); // same key every time -> previous blob auto-revoked
    return key;
  }

  async getCustomBackgroundUrl(storagePath: string): Promise<string> {
    return getCachedBlobUrl(storagePath) ?? '';
  }

  async deleteCustomBackground(storagePath: string): Promise<void> {
    revokeCachedBlobUrl(storagePath);
  }

  // --- Analytics report snapshots (Phase 4) ---------------------------------
  async saveAnalyticsReport(report: Omit<AnalyticsReport, 'id' | 'generatedAt'>): Promise<AnalyticsReport> {
    const full: AnalyticsReport = { ...report, id: newId(), generatedAt: nowISO() };
    return localTable.upsert(T_ANALYTICS_REPORTS, full);
  }

  async listAnalyticsReports(userId: string, limit = 50): Promise<AnalyticsReport[]> {
    return localTable
      .all<AnalyticsReport>(T_ANALYTICS_REPORTS)
      .filter((r) => r.userId === userId)
      .sort((a, b) => (a.periodEnd < b.periodEnd ? 1 : -1))
      .slice(0, limit);
  }

  // --- Export / delete personal data (Phase 4) ------------------------------
  async exportUserData(userId: string): Promise<ExportedUserData> {
    const goalIds = new Set(localTable.all<Goal>(T_GOALS).filter((g) => g.userId === userId).map((g) => g.id));
    return {
      exportedAt: nowISO(),
      userId,
      preferences: await this.getPreferences(userId),
      tasks: localTable.all<Task>(T_TASKS).filter((t) => t.userId === userId),
      occurrences: localTable.all<TaskOccurrence>(T_OCCURRENCES).filter((o) => o.userId === userId),
      evidence: localTable.all<TaskEvidence>(T_EVIDENCE).filter((e) => e.userId === userId),
      goals: localTable.all<Goal>(T_GOALS).filter((g) => g.userId === userId),
      milestones: localTable.all<GoalMilestone>(T_MILESTONES).filter((m) => goalIds.has(m.goalId)),
      motivationProfile: await this.getMotivationProfile(userId),
      motivationImages: localTable.all<MotivationImage>(T_MOTIVATION_IMAGES).filter((i) => i.userId === userId),
      checkins: localTable.all<DailyCheckin>(T_CHECKINS).filter((c) => c.userId === userId),
      activityLog: localTable.all<ActivityLogEntry>(T_ACTIVITY).filter((a) => a.userId === userId),
      notifications: localTable.all<AppNotification>(T_NOTIFICATIONS).filter((n) => n.userId === userId),
      wakeUpLogs: localTable.all<WakeUpLog>(T_WAKEUP_LOGS).filter((w) => w.userId === userId),
      analyticsReports: localTable.all<AnalyticsReport>(T_ANALYTICS_REPORTS).filter((r) => r.userId === userId),
    };
  }

  async deleteAllUserData(userId: string): Promise<void> {
    // Logged BEFORE the wipe, and activity_logs is deliberately excluded
    // from the removal loop below — it stays the one immutable record that
    // this happened, mirroring how the Supabase client treats it.
    await this.logActivity({
      userId,
      source: 'system',
      action: 'user_data_deleted',
      entityType: null,
      entityId: null,
      details: {},
    });

    const goalIds = new Set(localTable.all<Goal>(T_GOALS).filter((g) => g.userId === userId).map((g) => g.id));
    removeAllMatching<Task>(T_TASKS, (t) => t.userId === userId);
    removeAllMatching<TaskOccurrence>(T_OCCURRENCES, (o) => o.userId === userId);
    removeAllMatching<TaskEvidence>(T_EVIDENCE, (e) => e.userId === userId);
    removeAllMatching<Goal>(T_GOALS, (g) => g.userId === userId);
    removeAllMatching<GoalMilestone>(T_MILESTONES, (m) => goalIds.has(m.goalId));
    removeAllMatching<MotivationImage>(T_MOTIVATION_IMAGES, (i) => i.userId === userId);
    removeAllMatching<DailyCheckin>(T_CHECKINS, (c) => c.userId === userId);
    removeAllMatching<AppNotification>(T_NOTIFICATIONS, (n) => n.userId === userId);
    removeAllMatching<LocalPushSubscriptionRow>(T_PUSH_SUBSCRIPTIONS, (s) => s.userId === userId);
    removeAllMatching<WakeUpLog>(T_WAKEUP_LOGS, (w) => w.userId === userId);
    removeAllMatching<AnalyticsReport>(T_ANALYTICS_REPORTS, (r) => r.userId === userId);

    writeSingleton('prefs:' + userId, defaultPreferences(userId));
    writeSingleton('motivation:' + userId, defaultMotivationProfile(userId));
    revokeAllCachedBlobUrls();
  }
}

function removeAllMatching<T extends { id: string }>(table: string, matches: (row: T) => boolean): void {
  const kept = localTable.all<T>(table).filter((row) => !matches(row));
  localTable.replaceAll(table, kept);
}

export const MAX_EVIDENCE_BYTES = 8 * 1024 * 1024; // 8MB
export const ALLOWED_EVIDENCE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

export function validateImageFile(file: File): void {
  if (file.size > MAX_EVIDENCE_BYTES) {
    throw new Error('Ảnh quá lớn (tối đa 8MB). Vui lòng chọn ảnh khác hoặc nén trước khi tải lên.');
  }
  if (file.type && !ALLOWED_EVIDENCE_TYPES.includes(file.type)) {
    throw new Error('Định dạng ảnh không được hỗ trợ. Vui lòng dùng JPEG, PNG, WEBP hoặc HEIC.');
  }
}
