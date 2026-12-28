// ===========================================================================
// Domain types — mirrors the Supabase schema in supabase/migrations/0001_init.sql
// so the local data client and the (future) Supabase data client share one
// shape. Keep both in sync when changing this file.
// ===========================================================================

export type UUID = string;
export type ISODateTime = string; // timestamptz, ISO 8601 with offset/Z
export type ISODate = string; // date only, YYYY-MM-DD

export type TaskKind =
  | 'one_off' // Công việc một lần
  | 'daily' // Công việc hằng ngày
  | 'weekly' // Công việc hằng tuần
  | 'custom_days' // Công việc theo các thứ được chọn
  | 'date_range'; // Công việc trong một khoảng thời gian

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskOccurrenceStatus =
  | 'pending' // Chưa thực hiện
  | 'in_progress' // Đang thực hiện
  | 'completed' // Đã hoàn thành
  | 'skipped' // Bỏ qua
  | 'postponed' // Đã hoãn
  | 'overdue'; // Quá hạn (derived, not persisted as a dead-end state)

export interface RecurrenceRule {
  kind: TaskKind;
  /** ISO weekday numbers used by weekly/custom_days, 0=Sunday..6=Saturday */
  daysOfWeek?: number[];
  /** For date_range tasks */
  rangeStart?: ISODate;
  rangeEnd?: ISODate;
  /** Optional hard stop for any recurring rule, independent of rangeEnd */
  recurrenceEndDate?: ISODate | null;
  /** Daily report deadline for recurring occurrences, in the user's timezone (HH:mm). */
  dailyDueTime?: string;
}

export interface NotificationSettings {
  enabled: boolean;
  remindBeforeMinutes?: number;
}

/**
 * A task TEMPLATE. For recurring kinds this never represents a single day's
 * work — it only describes the pattern. Each calendar day that the pattern
 * applies to gets its own TaskOccurrence row, generated on demand and cached,
 * so editing or completing one occurrence never mutates history for others.
 */
export interface Task {
  id: UUID;
  userId: UUID;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  kind: TaskKind;
  /** For one_off tasks: the single scheduled date. Ignored for recurring kinds. */
  scheduledDate?: ISODate;
  startTime?: string; // "HH:mm"
  endTime?: string; // "HH:mm"
  estimatedDurationMinutes?: number;
  dueDate?: ISODate | null;
  recurrence: RecurrenceRule;
  notification: NotificationSettings;
  requiresEvidence: boolean;
  isArchived: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** A single calendar-day instance generated from a Task template. */
export interface TaskOccurrence {
  id: UUID;
  taskId: UUID;
  userId: UUID;
  occurrenceDate: ISODate;
  /** Immutable date this occurrence was originally generated for; occurrenceDate may move on postponement. */
  sourceOccurrenceDate?: ISODate;
  /** Immutable per-occurrence reporting cutoff captured when the occurrence is generated. */
  reportDeadline?: string | null;
  status: TaskOccurrenceStatus;
  priority: TaskPriority; // can diverge from template (per-occurrence override)
  scheduledStart: ISODateTime | null;
  scheduledEnd: ISODateTime | null;
  actualStart: ISODateTime | null;
  actualEnd: ISODateTime | null;
  note: string;
  evidenceRequired: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface TaskEvidence {
  id: UUID;
  occurrenceId: UUID;
  userId: UUID;
  storagePath: string; // path in private bucket (or local object-URL key in demo mode)
  mimeType: string;
  sizeBytes: number;
  note: string;
  createdAt: ISODateTime;
}

export type GoalTimeframe = 'short' | 'medium' | 'long';
export type GoalStatus = 'active' | 'completed' | 'abandoned' | 'overdue';

export interface GoalMilestone {
  id: UUID;
  goalId: UUID;
  title: string;
  targetDate: ISODate | null;
  isDone: boolean;
  completedAt: ISODateTime | null;
  order: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Goal {
  id: UUID;
  userId: UUID;
  title: string;
  description: string;
  reason: string; // "Lý do thực hiện"
  timeframe: GoalTimeframe;
  priority: TaskPriority;
  dueDate: ISODate | null;
  status: GoalStatus;
  /** 0-100, derived from milestones unless manually overridden */
  progressPercent: number;
  remindDaily: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  completedAt: ISODateTime | null;
}

export interface MotivationProfile {
  userId: UUID;
  ultimateDream: string;
  whoIWantToBecome: string;
  biggestGoal: string;
  reasonsToKeepGoing: string;
  coreValues: string;
  remindersToSelf: string;
  updatedAt: ISODateTime;
}

export interface MotivationImage {
  id: UUID;
  userId: UUID;
  storagePath: string; // or local object-URL key in demo mode
  caption: string;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  zIndex: number;
  createdAt: ISODateTime;
}

export type CheckinTaskDecision = 'completed' | 'not_completed' | 'skipped' | 'postponed';

export interface DailyCheckinTaskEntry {
  occurrenceId: UUID;
  decision: CheckinTaskDecision;
}

export interface DailyCheckin {
  id: UUID;
  userId: UUID;
  checkinDate: ISODate;
  totalPlanned: number;
  totalCompleted: number;
  totalNotCompleted: number;
  totalSkipped: number;
  completionRate: number; // 0-1
  noTaskCompleted: boolean; // "Hôm nay tôi chưa hoàn thành được công việc nào."
  highlights: string;
  personalNote: string;
  entries: DailyCheckinTaskEntry[];
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type VisualTheme = 'ocean' | 'sky' | 'cosmos' | 'forest' | 'custom';
export type ColorMode = 'dark' | 'light';

export interface CustomBackgroundSettings {
  storagePath: string | null; // or local object-URL key
  positionX: number; // 0-100 (%)
  positionY: number; // 0-100 (%)
  scale: number; // 1 = cover
  blurPx: number;
  overlayOpacity: number; // 0-1
}

export interface UserPreferences {
  userId: UUID;
  timezone: string; // IANA, e.g. "Asia/Ho_Chi_Minh"
  colorMode: ColorMode;
  theme: VisualTheme;
  customBackground: CustomBackgroundSettings | null;
  dailyReviewTime: string; // "HH:mm"
  wakeUp: WakeUpSettings;
  notificationPrefs: NotificationPreferences;
  updatedAt: ISODateTime;
}

export interface WakeUpSettings {
  enabled: boolean;
  expectedTime: string; // "HH:mm"
  confirmWindowMinutes: number;
  challengeEnabled: boolean;
  challengeDifficulty: 'easy' | 'normal' | 'hard';
  snoozeAllowed: boolean;
}

export interface WakeUpLog {
  id: UUID;
  userId: UUID;
  logDate: ISODate;
  expectedTime: ISODateTime;
  confirmedAt: ISODateTime | null;
  challengePassed: boolean | null;
  attempts: number;
  createdAt: ISODateTime;
}

export interface NotificationPreferences {
  masterEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  categories: Record<NotificationCategory, boolean>;
}

export type NotificationCategory =
  | 'upcoming_task'
  | 'overdue_task'
  | 'daily_review'
  | 'unconfirmed_tasks'
  | 'wake_up'
  | 'goal_reminder'
  | 'goal_deadline'
  | 'weekly_summary'
  | 'ai_suggestion';

export interface AppNotification {
  id: UUID;
  userId: UUID;
  category: NotificationCategory;
  title: string;
  body: string;
  relatedEntityId: UUID | null;
  isRead: boolean;
  deliveryStatus: 'pending' | 'sent' | 'failed';
  dedupeKey: string; // unique per logical event, prevents duplicate sends
  createdAt: ISODateTime;
}

export interface AnalyticsReport {
  id: UUID;
  userId: UUID;
  periodStart: ISODate;
  periodEnd: ISODate;
  generatedAt: ISODateTime;
  metrics: AnalyticsMetrics;
  aiSummary: string | null; // filled in Phase 2
}

export interface AnalyticsMetrics {
  totalTasks: number;
  completedTasks: number;
  notCompletedTasks: number;
  skippedTasks: number;
  completionRate: number;
  postponeCount: number;
  overdueCount: number;
  dailyCompletionCounts: { date: ISODate; completed: number; planned: number }[];
  weeklyStabilityScore: number; // 0-1, stddev-based consistency measure
  goalProgressAverage: number;
  wakeUpConfirmRate: number | null;
}

/** A full export of one user's personal data (feature_phase4_data_export).
 * Mirrors every table RLS scopes to `user_id` (or, for milestones, to the
 * parent goal's `user_id`) — see DataClient.exportUserData. Serialized to
 * JSON and offered as a browser download; nothing is sent anywhere. */
export interface ExportedUserData {
  exportedAt: ISODateTime;
  userId: UUID;
  preferences: UserPreferences;
  tasks: Task[];
  occurrences: TaskOccurrence[];
  evidence: TaskEvidence[];
  goals: Goal[];
  milestones: GoalMilestone[];
  motivationProfile: MotivationProfile;
  motivationImages: MotivationImage[];
  checkins: DailyCheckin[];
  activityLog: ActivityLogEntry[];
  notifications: AppNotification[];
  wakeUpLogs: WakeUpLog[];
  analyticsReports: AnalyticsReport[];
}

export interface AuthUser {
  id: UUID;
  email: string | null;
  displayName: string;
  createdAt: ISODateTime;
}

/** Discriminates whether the active backend is the local demo store or Supabase. */
export type BackendMode = 'local' | 'supabase';

// ===========================================================================
// AI assistant (Phase 2). The model never writes data directly — it can only
// return one of these action types, which the client validates against
// `ALLOWED_AI_ACTIONS` (src/lib/ai/actions.ts), then executes through the
// exact same DataClient methods used everywhere else in the app (so
// recurrence/validation/progress logic is never duplicated for the AI path).
// See `activity_logs` below.
// ===========================================================================

export const ALLOWED_AI_ACTIONS = [
  'create_task',
  'update_task',
  'reschedule_task',
  'create_goal',
  'update_goal',
  'create_milestone',
  'create_schedule',
  'generate_report',
  'review_productivity',
] as const;

export type AiActionType = (typeof ALLOWED_AI_ACTIONS)[number];

/** An action returned by the AI and structurally validated (see
 * src/lib/ai/actions.ts) before the client applies it through DataClient. */
export interface AiAction {
  type: AiActionType;
  /** Short Vietnamese description shown while the client applies the action. */
  summary: string;
  payload: Record<string, unknown>;
}

export interface AiActionRejection {
  type: string;
  reason: string;
}

export type AiChatRole = 'user' | 'assistant';

export interface AiActionResult {
  action: AiAction;
  status: 'applied' | 'rejected' | 'error';
  /** Vietnamese message shown next to the action after the user acts on it. */
  message?: string;
}

export interface AiChatMessage {
  id: UUID;
  role: AiChatRole;
  content: string;
  actions?: AiAction[];
  /** Keyed by the action's position within `actions` (not by object
   * identity, which would be fragile) — tracks whether/how each proposed
   * action completed automatically or failed during execution. */
  actionResults?: Record<number, AiActionResult>;
  createdAt: ISODateTime;
}

/** Mirrors `activity_logs` — append-only audit trail, written by the client
 * (both for the user's own manual actions and for AI actions it executed),
 * never updated or deleted. RLS: insert-own, select-own only. */
export interface ActivityLogEntry {
  id: UUID;
  userId: UUID;
  source: 'user' | 'ai' | 'system';
  action: string;
  entityType: string | null;
  entityId: UUID | null;
  details: Record<string, unknown>;
  createdAt: ISODateTime;
}

// ===========================================================================
// Notifications & Web Push (Phase 3). Mirrors `push_subscriptions` — the
// shape returned by `PushSubscription.toJSON()` in every evergreen browser.
// ===========================================================================

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: PushSubscriptionKeys;
}
