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

/**
 * Common contract both the local (demo/offline) store and the Supabase
 * store implement. Every call is async so swapping implementations never
 * touches calling code — components only ever talk to `getDataClient()`.
 */
export interface DataClient {
  readonly mode: 'local' | 'supabase';

  // --- Auth -----------------------------------------------------------
  getCurrentUser(): Promise<AuthUser | null>;
  /** The current session's JWT access token, or null when there isn't one
   * (always null in local-demo mode — there is no real auth session to
   * hand out). Used only by the Phase 2 assistant feature, to let the
   * ai-assistant Netlify function verify the caller when it's wired to a
   * real Supabase project (see netlify/functions/README.md). */
  getAccessToken(): Promise<string | null>;
  signInOrCreateLocalProfile(displayName: string, email?: string): Promise<AuthUser>;
  signInWithPassword(username: string, password: string): Promise<AuthUser>;
  signUpWithPassword(username: string, password: string, displayName: string): Promise<AuthUser>;
  signOut(): Promise<void>;

  // --- Preferences ------------------------------------------------------
  getPreferences(userId: string): Promise<UserPreferences>;
  updatePreferences(userId: string, patch: Partial<UserPreferences>): Promise<UserPreferences>;

  // --- Tasks --------------------------------------------------------
  listTasks(userId: string): Promise<Task[]>;
  createTask(task: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): Promise<Task>;
  updateTask(id: string, patch: Partial<Task>): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  duplicateTask(id: string): Promise<Task>;

  // --- Occurrences ----------------------------------------------------
  /** Ensures occurrences exist for every applicable date in [start,end] for all active tasks, then returns them for the range. Idempotent. */
  ensureAndListOccurrences(userId: string, startISO: string, endISO: string): Promise<TaskOccurrence[]>;
  updateOccurrence(id: string, patch: Partial<TaskOccurrence>): Promise<TaskOccurrence>;
  rescheduleOccurrence(id: string, newDateISO: string): Promise<TaskOccurrence>;
  listOccurrencesByIds(ids: string[]): Promise<TaskOccurrence[]>;
  listOccurrenceHistory(userId: string, beforeISO: string, limit?: number): Promise<TaskOccurrence[]>;

  // --- Evidence ---------------------------------------------------------
  uploadEvidence(
    occurrenceId: string,
    userId: string,
    file: File,
    note: string,
  ): Promise<TaskEvidence>;
  listEvidenceForOccurrence(occurrenceId: string): Promise<TaskEvidence[]>;
  getEvidenceUrl(evidence: TaskEvidence): Promise<string>;

  // --- Goals --------------------------------------------------------
  listGoals(userId: string): Promise<Goal[]>;
  createGoal(goal: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'progressPercent' | 'completedAt'>): Promise<Goal>;
  updateGoal(id: string, patch: Partial<Goal>): Promise<Goal>;
  deleteGoal(id: string): Promise<void>;
  listMilestones(goalId: string): Promise<GoalMilestone[]>;
  createMilestone(milestone: Omit<GoalMilestone, 'id' | 'createdAt' | 'updatedAt'>): Promise<GoalMilestone>;
  updateMilestone(id: string, patch: Partial<GoalMilestone>): Promise<GoalMilestone>;
  deleteMilestone(id: string): Promise<void>;

  // --- Motivation -----------------------------------------------------
  getMotivationProfile(userId: string): Promise<MotivationProfile>;
  updateMotivationProfile(userId: string, patch: Partial<MotivationProfile>): Promise<MotivationProfile>;
  listMotivationImages(userId: string): Promise<MotivationImage[]>;
  addMotivationImage(userId: string, file: File, caption: string): Promise<MotivationImage>;
  updateMotivationImage(id: string, patch: Partial<MotivationImage>): Promise<MotivationImage>;
  deleteMotivationImage(id: string): Promise<void>;
  getMotivationImageUrl(image: MotivationImage): Promise<string>;

  // --- Daily checkin ----------------------------------------------------
  getCheckinForDate(userId: string, dateISO: string): Promise<DailyCheckin | null>;
  saveCheckin(checkin: Omit<DailyCheckin, 'id' | 'createdAt' | 'updatedAt'>): Promise<DailyCheckin>;
  listCheckinHistory(userId: string, limit?: number): Promise<DailyCheckin[]>;

  // --- Activity log (Phase 2 — AI action audit trail) --------------------
  /** Append-only. Used for the user's own significant actions (source:
   * 'user') and for every AI action once the user approves and it is
   * applied (source: 'ai') — never for an AI action that was rejected or
   * merely proposed. */
  logActivity(entry: Omit<ActivityLogEntry, 'id' | 'createdAt'>): Promise<ActivityLogEntry>;
  listActivity(userId: string, limit?: number): Promise<ActivityLogEntry[]>;

  // --- Notifications (Phase 3) -------------------------------------------
  listNotifications(userId: string, limit?: number): Promise<AppNotification[]>;
  /** Creates the notification unless one already exists for this
   * (userId, dedupeKey) pair — mirrors the `unique(user_id, dedupe_key)`
   * constraint on the `notifications` table. Returns null for a duplicate,
   * so callers (src/features/notifications/useNotifications.ts) can tell a
   * genuinely new notification (worth a foreground browser Notification)
   * from one that was already surfaced. */
  createNotificationIfAbsent(
    input: Omit<AppNotification, 'id' | 'createdAt' | 'isRead'>,
  ): Promise<AppNotification | null>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(userId: string): Promise<void>;

  // --- Web Push subscriptions (Phase 3) ------------------------------------
  savePushSubscription(userId: string, subscription: PushSubscriptionInput): Promise<void>;
  removePushSubscription(endpoint: string): Promise<void>;

  // --- Wake-up log (Phase 3 / feature_6_advanced_wake_up) ------------------
  getWakeUpLogForDate(userId: string, dateISO: string): Promise<WakeUpLog | null>;
  saveWakeUpLog(log: Omit<WakeUpLog, 'id' | 'createdAt'>): Promise<WakeUpLog>;
  listWakeUpLogs(userId: string, limit?: number): Promise<WakeUpLog[]>;

  // --- Custom background (Phase 4) -----------------------------------------
  /** Uploads the image and returns its storagePath — the caller still has to
   * persist that path via updatePreferences({ customBackground: { ... } }),
   * same division of responsibility as evidence/motivation images. */
  uploadCustomBackground(userId: string, file: File): Promise<string>;
  getCustomBackgroundUrl(storagePath: string): Promise<string>;
  /** Best-effort: never throws, so replacing a background never blocks on a
   * failed cleanup of the old file. */
  deleteCustomBackground(storagePath: string): Promise<void>;

  // --- Analytics report snapshots (Phase 4) --------------------------------
  saveAnalyticsReport(report: Omit<AnalyticsReport, 'id' | 'generatedAt'>): Promise<AnalyticsReport>;
  listAnalyticsReports(userId: string, limit?: number): Promise<AnalyticsReport[]>;

  // --- Export / delete personal data (Phase 4) -----------------------------
  exportUserData(userId: string): Promise<ExportedUserData>;
  /** Deletes every row this user owns across every table (tasks/goals cascade
   * to their occurrences/evidence/milestones), resets preferences and the
   * motivation profile to defaults, and best-effort deletes their storage
   * files. Does NOT delete the auth account itself or sign the user out —
   * see SettingsPage for why, and call signOut() separately afterwards. */
  deleteAllUserData(userId: string): Promise<void>;
}
