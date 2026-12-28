// ===========================================================================
// Supabase-backed DataClient implementation.
//
// Activated automatically once VITE_SUPABASE_URL and
// VITE_SUPABASE_PUBLISHABLE_KEY are set (see src/lib/dataClient/index.ts).
// Column names here must stay in sync with supabase/migrations/0001_init.sql.
//
// Live Supabase schema is connected and the report-deadline trigger has been
// applied and verified. The full DataClient surface is not covered by one
// end-to-end test, so keep method-level tests and production smoke checks in
// place when changing schema or storage behavior.
// ===========================================================================

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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
import { nowISO } from '../dates';
import { DEFAULT_TIMEZONE } from '../dates';
import type { DataClient } from './types';
import { validateImageFile } from './local';
import { calcGoalProgressPercent } from '../goalProgress';

const EVIDENCE_BUCKET = 'task-evidence';
const MOTIVATION_BUCKET = 'motivation-images';
const CUSTOM_BG_BUCKET = 'custom-backgrounds';

const INTERNAL_AUTH_DOMAIN = 'users.example.com';
// Accounts created by early desktop builds used this synthetic domain.
// It cannot receive email, but existing passwords remain valid in Supabase Auth.
const LEGACY_INTERNAL_AUTH_DOMAINS = ['life-manager.local'];

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function usernameToAuthEmail(username: string): string {
  const normalized = normalizeUsername(username);
  if (!normalized) throw new Error('Vui lòng nhập tên đăng nhập.');
  if (!/^[a-z0-9_.-]+$/.test(normalized)) {
    throw new Error('Tên đăng nhập chỉ gồm chữ, số, dấu chấm, dấu gạch dưới hoặc dấu gạch ngang.');
  }
  return `${normalized}@${INTERNAL_AUTH_DOMAIN}`;
}

export function loginIdentifierToAuthEmails(identifier: string): string[] {
  const value = identifier.trim();
  if (!value) throw new Error('Vui lòng nhập tên đăng nhập hoặc email.');

  // Actual email addresses (e.g. users created from the Supabase dashboard)
  // are used as entered. Username accounts use synthetic email aliases.
  if (value.includes('@')) {
    const email = value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Email đăng nhập không hợp lệ.');
    }
    return [email];
  }

  const normalized = normalizeUsername(value);
  const primary = usernameToAuthEmail(normalized);
  const legacy = LEGACY_INTERNAL_AUTH_DOMAINS.map((domain) => `${normalized}@${domain}`);
  return [...new Set([primary, ...legacy])];
}

/** Canonical auth email used when creating new username accounts. */
export function loginIdentifierToAuthEmail(identifier: string): string {
  return loginIdentifierToAuthEmails(identifier)[0];
}

export function createSupabaseClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
}

export class SupabaseDataClient implements DataClient {
  readonly mode = 'supabase' as const;
  constructor(private db: SupabaseClient) {}

  private async requireUserId(): Promise<string> {
    const {
      data: { user },
    } = await this.db.auth.getUser();
    if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    return user.id;
  }

  // --- Auth ---------------------------------------------------------------
  async getCurrentUser(): Promise<AuthUser | null> {
    const {
      data: { user },
    } = await this.db.auth.getUser();
    if (!user) return null;
    const { data: profile } = await this.db.from('profiles').select('*').eq('id', user.id).maybeSingle();
    const username = typeof user.user_metadata?.username === 'string'
      ? user.user_metadata.username
      : null;
    return {
      id: user.id,
      email: null,
      displayName: profile?.display_name ?? username ?? 'Bạn',
      createdAt: user.created_at ?? nowISO(),
    };
  }

  async getAccessToken(): Promise<string | null> {
    const { data } = await this.db.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async signInOrCreateLocalProfile(): Promise<AuthUser> {
    throw new Error('Supabase đã được cấu hình — vui lòng đăng nhập bằng tên đăng nhập/mật khẩu thay vì chế độ demo.');
  }

  async signInWithPassword(username: string, password: string): Promise<AuthUser> {
    const emailAliases = loginIdentifierToAuthEmails(username);
    let lastAuthError: (Error & { code?: string; status?: number }) | null = null;

    // Try the current alias first, then aliases used by older builds.
    // Retry only invalid credentials; rate limits and other errors are final.
    for (const email of emailAliases) {
      const { error } = await this.db.auth.signInWithPassword({ email, password });
      if (!error) {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Đăng nhập thành công nhưng không tải được hồ sơ người dùng.');
        return user;
      }

      lastAuthError = error as Error & { code?: string; status?: number };
      const invalidCredentials =
        lastAuthError.code === 'invalid_credentials' ||
        /invalid login credentials/i.test(lastAuthError.message);
      if (!invalidCredentials) break;
    }

    if (lastAuthError) {
      throw new Error(mapAuthError(lastAuthError.message, lastAuthError.code, lastAuthError.status));
    }
    throw new Error('Đăng nhập thất bại. Vui lòng kiểm tra tên đăng nhập và mật khẩu.');
  }

  async signUpWithPassword(username: string, password: string, displayName: string): Promise<AuthUser> {
    const normalizedUsername = normalizeUsername(username);
    const { data, error } = await this.db.auth.signUp({
      email: usernameToAuthEmail(normalizedUsername),
      password,
      options: {
        data: {
          username: normalizedUsername,
          display_name: displayName,
        },
      },
    });
    if (error) {
      const authError = error as Error & { code?: string; status?: number };
      throw new Error(mapAuthError(authError.message, authError.code, authError.status));
    }
    if (!data.session) {
      throw new Error(
        'Tài khoản đã được tạo nhưng Supabase đang yêu cầu xác nhận email nên chưa có phiên đăng nhập. Tên đăng nhập của ứng dụng dùng email nội bộ không nhận thư; quản trị viên cần tắt Email Confirmations trong Supabase Auth để kiểu tài khoản này đăng nhập được. Tài khoản đã tạo, không cần đăng ký lại.',
      );
    }
    if (data.user) {
      await this.db.from('profiles').upsert({ id: data.user.id, display_name: displayName, created_at: nowISO() });
    }
    const user = await this.getCurrentUser();
    if (!user) throw new Error('Đăng ký thành công nhưng chưa thể tải hồ sơ. Vui lòng đăng nhập lại.');
    return user;
  }

  async signOut(): Promise<void> {
    await this.db.auth.signOut();
  }

  // --- Preferences ----------------------------------------------------
  async getPreferences(userId: string): Promise<UserPreferences> {
    const { data, error } = await this.db.from('user_preferences').select('*').eq('user_id', userId).maybeSingle();
    if (error) throw new Error('Không thể tải tùy chọn người dùng: ' + error.message);
    if (!data) {
      const fallback = defaultPreferencesRow(userId);
      const { data: inserted, error: insertErr } = await this.db
        .from('user_preferences')
        .insert(fallback)
        .select('*')
        .single();
      if (insertErr) throw new Error('Không thể khởi tạo tùy chọn: ' + insertErr.message);
      return prefsRowToDomain(inserted);
    }
    return prefsRowToDomain(data);
  }

  async updatePreferences(userId: string, patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const current = await this.getPreferences(userId);
    const merged = { ...current, ...patch };
    const { data, error } = await this.db
      .from('user_preferences')
      .update(prefsDomainToRow(merged))
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw new Error('Không thể lưu tùy chọn: ' + error.message);
    return prefsRowToDomain(data);
  }

  // --- Tasks ------------------------------------------------------------
  async listTasks(userId: string): Promise<Task[]> {
    const { data, error } = await this.db
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .eq('is_archived', false)
      .order('created_at', { ascending: true });
    if (error) throw new Error('Không thể tải danh sách công việc: ' + error.message);
    return (data ?? []).map(taskRowToDomain);
  }

  async createTask(task: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): Promise<Task> {
    const { data, error } = await this.db.from('tasks').insert(taskDomainToRow(task)).select('*').single();
    if (error) throw new Error('Không thể tạo công việc: ' + error.message);
    return taskRowToDomain(data);
  }

  async updateTask(id: string, patch: Partial<Task>): Promise<Task> {
    const { data, error } = await this.db
      .from('tasks')
      .update({ ...taskDomainToRow(patch as Task), updated_at: nowISO() })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error('Không thể cập nhật công việc: ' + error.message);
    return taskRowToDomain(data);
  }

  async deleteTask(id: string): Promise<void> {
    const { error } = await this.db.from('tasks').update({ is_archived: true, updated_at: nowISO() }).eq('id', id);
    if (error) throw new Error('Không thể xóa công việc: ' + error.message);
  }

  async duplicateTask(id: string): Promise<Task> {
    const { data: existing, error } = await this.db.from('tasks').select('*').eq('id', id).single();
    if (error || !existing) throw new Error('Không tìm thấy công việc để sao chép.');
    const copy = { ...existing, id: undefined, title: existing.title + ' (bản sao)' };
    const { data, error: insertErr } = await this.db.from('tasks').insert(copy).select('*').single();
    if (insertErr) throw new Error('Không thể sao chép công việc: ' + insertErr.message);
    return taskRowToDomain(data);
  }

  // --- Occurrences --------------------------------------------------------
  // Scheduled notification delivery runs through the Cloudflare Cron Worker
  // and Pages Function. This RPC generates occurrences on demand when a user
  // opens a date range before the scheduled notification pass. The client call below is the
  // same idempotent upsert, used for on-demand generation when the user
  // opens a date range before the scheduled job has caught up.
  async ensureAndListOccurrences(userId: string, startISO: string, endISO: string): Promise<TaskOccurrence[]> {
    const { error } = await this.db.rpc('ensure_task_occurrences', {
      p_user_id: userId,
      p_start_date: startISO,
      p_end_date: endISO,
    });
    if (error) {
      throw new Error(
        'Không thể tạo lịch công việc từ Supabase (RPC ensure_task_occurrences): ' +
          error.message +
          '. Kiểm tra migration đã chạy chưa.',
      );
    }
    const { data: rows, error: listErr } = await this.db
      .from('task_occurrences')
      .select('*')
      .eq('user_id', userId)
      .gte('occurrence_date', startISO)
      .lte('occurrence_date', endISO);
    if (listErr) throw new Error('Không thể tải danh sách công việc theo ngày: ' + listErr.message);
    return (rows ?? []).map(occRowToDomain);
  }

  async updateOccurrence(id: string, patch: Partial<TaskOccurrence>): Promise<TaskOccurrence> {
    const { data, error } = await this.db
      .from('task_occurrences')
      .update({ ...occDomainToRow(patch as TaskOccurrence), updated_at: nowISO() })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error('Không thể cập nhật trạng thái công việc: ' + error.message);
    return occRowToDomain(data);
  }

  async rescheduleOccurrence(id: string, newDateISO: string): Promise<TaskOccurrence> {
    return this.updateOccurrence(id, { occurrenceDate: newDateISO, status: 'postponed' });
  }

  async listOccurrencesByIds(ids: string[]): Promise<TaskOccurrence[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.db.from('task_occurrences').select('*').in('id', ids);
    if (error) throw new Error('Không thể tải công việc: ' + error.message);
    return (data ?? []).map(occRowToDomain);
  }

  async listOccurrenceHistory(userId: string, beforeISO: string, limit = 200): Promise<TaskOccurrence[]> {
    const { data, error } = await this.db
      .from('task_occurrences')
      .select('*')
      .eq('user_id', userId)
      .lte('occurrence_date', beforeISO)
      .order('occurrence_date', { ascending: false })
      .limit(limit);
    if (error) throw new Error('Không thể tải lịch sử: ' + error.message);
    return (data ?? []).map(occRowToDomain);
  }

  // --- Evidence -----------------------------------------------------------
  async uploadEvidence(occurrenceId: string, userId: string, file: File, note: string): Promise<TaskEvidence> {
    validateImageFile(file);
    const path = `${userId}/${occurrenceId}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const { error: uploadErr } = await this.db.storage.from(EVIDENCE_BUCKET).upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploadErr) throw new Error('Tải ảnh minh chứng thất bại: ' + uploadErr.message);

    const { data, error } = await this.db
      .from('task_evidence')
      .insert({
        occurrence_id: occurrenceId,
        user_id: userId,
        storage_path: path,
        mime_type: file.type,
        size_bytes: file.size,
        note,
      })
      .select('*')
      .single();
    if (error) {
      // Best-effort cleanup if the DB insert failed after a successful upload.
      await this.db.storage.from(EVIDENCE_BUCKET).remove([path]);
      throw new Error('Không thể lưu thông tin ảnh minh chứng: ' + error.message);
    }
    return evidenceRowToDomain(data);
  }

  async listEvidenceForOccurrence(occurrenceId: string): Promise<TaskEvidence[]> {
    const { data, error } = await this.db.from('task_evidence').select('*').eq('occurrence_id', occurrenceId);
    if (error) throw new Error('Không thể tải ảnh minh chứng: ' + error.message);
    return (data ?? []).map(evidenceRowToDomain);
  }

  async getEvidenceUrl(evidence: TaskEvidence): Promise<string> {
    const { data, error } = await this.db.storage
      .from(EVIDENCE_BUCKET)
      .createSignedUrl(evidence.storagePath, 60 * 10);
    if (error) throw new Error('Không thể tạo đường dẫn xem ảnh: ' + error.message);
    return data.signedUrl;
  }

  // --- Goals --------------------------------------------------------------
  async listGoals(userId: string): Promise<Goal[]> {
    const { data, error } = await this.db.from('goals').select('*').eq('user_id', userId).order('created_at');
    if (error) throw new Error('Không thể tải mục tiêu: ' + error.message);
    return (data ?? []).map(goalRowToDomain);
  }

  async createGoal(
    goal: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'progressPercent' | 'completedAt'>,
  ): Promise<Goal> {
    const { data, error } = await this.db
      .from('goals')
      .insert({ ...goalDomainToRow(goal as Goal), progress_percent: 0, completed_at: null })
      .select('*')
      .single();
    if (error) throw new Error('Không thể tạo mục tiêu: ' + error.message);
    return goalRowToDomain(data);
  }

  async updateGoal(id: string, patch: Partial<Goal>): Promise<Goal> {
    const { data, error } = await this.db
      .from('goals')
      .update({ ...goalDomainToRow(patch as Goal), updated_at: nowISO() })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error('Không thể cập nhật mục tiêu: ' + error.message);
    return goalRowToDomain(data);
  }

  async deleteGoal(id: string): Promise<void> {
    const { error } = await this.db.from('goals').delete().eq('id', id);
    if (error) throw new Error('Không thể xóa mục tiêu: ' + error.message);
  }

  async listMilestones(goalId: string): Promise<GoalMilestone[]> {
    const { data, error } = await this.db
      .from('goal_milestones')
      .select('*')
      .eq('goal_id', goalId)
      .order('order_index');
    if (error) throw new Error('Không thể tải cột mốc: ' + error.message);
    return (data ?? []).map(milestoneRowToDomain);
  }

  async createMilestone(milestone: Omit<GoalMilestone, 'id' | 'createdAt' | 'updatedAt'>): Promise<GoalMilestone> {
    const { data, error } = await this.db
      .from('goal_milestones')
      .insert(milestoneDomainToRow(milestone as GoalMilestone))
      .select('*')
      .single();
    if (error) throw new Error('Không thể tạo cột mốc: ' + error.message);
    await this.recalcGoalProgress(milestone.goalId);
    return milestoneRowToDomain(data);
  }

  async updateMilestone(id: string, patch: Partial<GoalMilestone>): Promise<GoalMilestone> {
    const { data, error } = await this.db
      .from('goal_milestones')
      .update({ ...milestoneDomainToRow(patch as GoalMilestone), updated_at: nowISO() })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error('Không thể cập nhật cột mốc: ' + error.message);
    await this.recalcGoalProgress(data.goal_id);
    return milestoneRowToDomain(data);
  }

  async deleteMilestone(id: string): Promise<void> {
    const { data } = await this.db.from('goal_milestones').select('goal_id').eq('id', id).single();
    const { error } = await this.db.from('goal_milestones').delete().eq('id', id);
    if (error) throw new Error('Không thể xóa cột mốc: ' + error.message);
    if (data) await this.recalcGoalProgress(data.goal_id);
  }

  private async recalcGoalProgress(goalId: string): Promise<void> {
    const milestones = await this.listMilestones(goalId);
    if (milestones.length === 0) return;
    const { data: goalRow } = await this.db.from('goals').select('progress_percent').eq('id', goalId).maybeSingle();
    const percent = calcGoalProgressPercent(milestones, goalRow?.progress_percent ?? 0);
    await this.db.from('goals').update({ progress_percent: percent, updated_at: nowISO() }).eq('id', goalId);
  }

  // --- Motivation -----------------------------------------------------
  async getMotivationProfile(userId: string): Promise<MotivationProfile> {
    const { data, error } = await this.db
      .from('motivation_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error('Không thể tải hồ sơ động lực: ' + error.message);
    if (!data) {
      const fallback = { user_id: userId, updated_at: nowISO() };
      const { data: inserted, error: insErr } = await this.db
        .from('motivation_profiles')
        .insert(fallback)
        .select('*')
        .single();
      if (insErr) throw new Error('Không thể khởi tạo hồ sơ động lực: ' + insErr.message);
      return motivationRowToDomain(inserted);
    }
    return motivationRowToDomain(data);
  }

  async updateMotivationProfile(userId: string, patch: Partial<MotivationProfile>): Promise<MotivationProfile> {
    const { data, error } = await this.db
      .from('motivation_profiles')
      .update({ ...motivationDomainToRow(patch as MotivationProfile), updated_at: nowISO() })
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw new Error('Không thể lưu hồ sơ động lực: ' + error.message);
    return motivationRowToDomain(data);
  }

  async listMotivationImages(userId: string): Promise<MotivationImage[]> {
    const { data, error } = await this.db.from('motivation_images').select('*').eq('user_id', userId);
    if (error) throw new Error('Không thể tải ảnh động lực: ' + error.message);
    return (data ?? []).map(motivationImageRowToDomain);
  }

  async addMotivationImage(userId: string, file: File, caption: string): Promise<MotivationImage> {
    validateImageFile(file);
    const { data: lastImage, error: orderErr } = await this.db
      .from('motivation_images')
      .select('z_index')
      .eq('user_id', userId)
      .order('z_index', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (orderErr) throw new Error('Không thể xác định thứ tự ảnh động lực: ' + orderErr.message);
    const nextZIndex = (lastImage?.z_index ?? 0) + 1;
    const path = `${userId}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const { error: uploadErr } = await this.db.storage.from(MOTIVATION_BUCKET).upload(path, file, {
      contentType: file.type,
    });
    if (uploadErr) throw new Error('Tải ảnh lên thất bại: ' + uploadErr.message);
    const { data, error } = await this.db
      .from('motivation_images')
      .insert({ user_id: userId, storage_path: path, caption, position_x: 50, position_y: 50, width: 640, height: 480, z_index: nextZIndex })
      .select('*')
      .single();
    if (error) throw new Error('Không thể lưu ảnh động lực: ' + error.message);
    return motivationImageRowToDomain(data);
  }

  async updateMotivationImage(id: string, patch: Partial<MotivationImage>): Promise<MotivationImage> {
    const { data, error } = await this.db
      .from('motivation_images')
      .update(motivationImageDomainToRow(patch as MotivationImage))
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error('Không thể cập nhật ảnh: ' + error.message);
    return motivationImageRowToDomain(data);
  }

  async deleteMotivationImage(id: string): Promise<void> {
    const { data } = await this.db.from('motivation_images').select('storage_path').eq('id', id).single();
    const { error } = await this.db.from('motivation_images').delete().eq('id', id);
    if (error) throw new Error('Không thể xóa ảnh: ' + error.message);
    if (data?.storage_path) await this.db.storage.from(MOTIVATION_BUCKET).remove([data.storage_path]);
  }

  async getMotivationImageUrl(image: MotivationImage): Promise<string> {
    const { data, error } = await this.db.storage
      .from(MOTIVATION_BUCKET)
      .createSignedUrl(image.storagePath, 60 * 30);
    if (error) throw new Error('Không thể tạo đường dẫn xem ảnh: ' + error.message);
    return data.signedUrl;
  }

  // --- Daily checkin ------------------------------------------------------
  async getCheckinForDate(userId: string, dateISO: string): Promise<DailyCheckin | null> {
    const { data, error } = await this.db
      .from('daily_checkins')
      .select('*')
      .eq('user_id', userId)
      .eq('checkin_date', dateISO)
      .maybeSingle();
    if (error) throw new Error('Không thể tải tổng kết ngày: ' + error.message);
    return data ? checkinRowToDomain(data) : null;
  }

  async saveCheckin(checkin: Omit<DailyCheckin, 'id' | 'createdAt' | 'updatedAt'>): Promise<DailyCheckin> {
    const { data, error } = await this.db
      .from('daily_checkins')
      .upsert(checkinDomainToRow(checkin as DailyCheckin), { onConflict: 'user_id,checkin_date' })
      .select('*')
      .single();
    if (error) throw new Error('Không thể lưu tổng kết ngày: ' + error.message);
    return checkinRowToDomain(data);
  }

  async listCheckinHistory(userId: string, limit = 60): Promise<DailyCheckin[]> {
    const { data, error } = await this.db
      .from('daily_checkins')
      .select('*')
      .eq('user_id', userId)
      .order('checkin_date', { ascending: false })
      .limit(limit);
    if (error) throw new Error('Không thể tải lịch sử tổng kết: ' + error.message);
    return (data ?? []).map(checkinRowToDomain);
  }

  // --- Activity log (Phase 2) ----------------------------------------------
  async logActivity(entry: Omit<ActivityLogEntry, 'id' | 'createdAt'>): Promise<ActivityLogEntry> {
    const { data, error } = await this.db
      .from('activity_logs')
      .insert({
        user_id: entry.userId,
        source: entry.source,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId,
        details: entry.details,
      })
      .select('*')
      .single();
    if (error) throw new Error('Không thể ghi nhật ký hoạt động: ' + error.message);
    return activityRowToDomain(data);
  }

  async listActivity(userId: string, limit = 100): Promise<ActivityLogEntry[]> {
    const { data, error } = await this.db
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error('Không thể tải nhật ký hoạt động: ' + error.message);
    return (data ?? []).map(activityRowToDomain);
  }

  // --- Notifications (Phase 3) ---------------------------------------------
  async listNotifications(userId: string, limit = 50): Promise<AppNotification[]> {
    const { data, error } = await this.db
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error('Không thể tải thông báo: ' + error.message);
    return (data ?? []).map(notificationRowToDomain);
  }

  async createNotificationIfAbsent(
    input: Omit<AppNotification, 'id' | 'createdAt' | 'isRead'>,
  ): Promise<AppNotification | null> {
    // `ignoreDuplicates` relies on the `unique(user_id, dedupe_key)`
    // constraint in supabase/migrations/0001_init.sql: on a conflict,
    // PostgREST returns no row (not the existing one), which is exactly the
    // "already surfaced, nothing new to do" signal callers need.
    const { data, error } = await this.db
      .from('notifications')
      .upsert(
        {
          user_id: input.userId,
          category: input.category,
          title: input.title,
          body: input.body,
          related_entity_id: input.relatedEntityId,
          delivery_status: input.deliveryStatus,
          dedupe_key: input.dedupeKey,
        },
        { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
      )
      .select('*');
    if (error) throw new Error('Không thể tạo thông báo: ' + error.message);
    if (!data || data.length === 0) return null;
    return notificationRowToDomain(data[0]);
  }

  async markNotificationRead(id: string): Promise<void> {
    const { error } = await this.db.from('notifications').update({ is_read: true }).eq('id', id);
    if (error) throw new Error('Không thể đánh dấu đã đọc: ' + error.message);
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const { error } = await this.db
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);
    if (error) throw new Error('Không thể đánh dấu tất cả đã đọc: ' + error.message);
  }

  // --- Web Push subscriptions (Phase 3) ------------------------------------
  async savePushSubscription(userId: string, subscription: PushSubscriptionInput): Promise<void> {
    const { error } = await this.db
      .from('push_subscriptions')
      .upsert(
        { user_id: userId, endpoint: subscription.endpoint, keys: subscription.keys, expired_at: null },
        { onConflict: 'endpoint' },
      );
    if (error) throw new Error('Không thể lưu đăng ký nhận thông báo đẩy: ' + error.message);
  }

  async removePushSubscription(endpoint: string): Promise<void> {
    const { error } = await this.db.from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (error) throw new Error('Không thể hủy đăng ký nhận thông báo đẩy: ' + error.message);
  }

  // --- Wake-up log (Phase 3 / feature_6) ------------------------------------
  async getWakeUpLogForDate(userId: string, dateISO: string): Promise<WakeUpLog | null> {
    const { data, error } = await this.db
      .from('wake_up_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('log_date', dateISO)
      .maybeSingle();
    if (error) throw new Error('Không thể tải nhật ký thức dậy: ' + error.message);
    return data ? wakeUpLogRowToDomain(data) : null;
  }

  async saveWakeUpLog(log: Omit<WakeUpLog, 'id' | 'createdAt'>): Promise<WakeUpLog> {
    const { data, error } = await this.db
      .from('wake_up_logs')
      .upsert(
        {
          user_id: log.userId,
          log_date: log.logDate,
          expected_time: log.expectedTime,
          confirmed_at: log.confirmedAt,
          challenge_passed: log.challengePassed,
          attempts: log.attempts,
        },
        { onConflict: 'user_id,log_date' },
      )
      .select('*')
      .single();
    if (error) throw new Error('Không thể lưu nhật ký thức dậy: ' + error.message);
    return wakeUpLogRowToDomain(data);
  }

  async listWakeUpLogs(userId: string, limit = 60): Promise<WakeUpLog[]> {
    const { data, error } = await this.db
      .from('wake_up_logs')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .limit(limit);
    if (error) throw new Error('Không thể tải lịch sử thức dậy: ' + error.message);
    return (data ?? []).map(wakeUpLogRowToDomain);
  }

  // --- Custom background (Phase 4) ------------------------------------------
  async uploadCustomBackground(userId: string, file: File): Promise<string> {
    validateImageFile(file);
    const path = `${userId}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const { error } = await this.db.storage.from(CUSTOM_BG_BUCKET).upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (error) throw new Error('Tải ảnh nền thất bại: ' + error.message);
    return path;
  }

  async getCustomBackgroundUrl(storagePath: string): Promise<string> {
    const { data, error } = await this.db.storage.from(CUSTOM_BG_BUCKET).createSignedUrl(storagePath, 60 * 10);
    if (error) throw new Error('Không thể tạo đường dẫn xem ảnh nền: ' + error.message);
    return data.signedUrl;
  }

  async deleteCustomBackground(storagePath: string): Promise<void> {
    try {
      await this.db.storage.from(CUSTOM_BG_BUCKET).remove([storagePath]);
    } catch {
      // Best-effort cleanup only — see DataClient.deleteCustomBackground.
    }
  }

  // --- Analytics report snapshots (Phase 4) ---------------------------------
  async saveAnalyticsReport(report: Omit<AnalyticsReport, 'id' | 'generatedAt'>): Promise<AnalyticsReport> {
    const { data, error } = await this.db
      .from('analytics_reports')
      .insert({
        user_id: report.userId,
        period_start: report.periodStart,
        period_end: report.periodEnd,
        metrics: report.metrics,
        ai_summary: report.aiSummary,
      })
      .select('*')
      .single();
    if (error) throw new Error('Không thể lưu báo cáo phân tích: ' + error.message);
    return analyticsReportRowToDomain(data);
  }

  async listAnalyticsReports(userId: string, limit = 50): Promise<AnalyticsReport[]> {
    const { data, error } = await this.db
      .from('analytics_reports')
      .select('*')
      .eq('user_id', userId)
      .order('period_end', { ascending: false })
      .limit(limit);
    if (error) throw new Error('Không thể tải lịch sử báo cáo: ' + error.message);
    return (data ?? []).map(analyticsReportRowToDomain);
  }

  // --- Export / delete personal data (Phase 4) ------------------------------
  async exportUserData(userId: string): Promise<ExportedUserData> {
    const preferences = await this.getPreferences(userId);
    const motivationProfile = await this.getMotivationProfile(userId);

    const [tasksRes, occRes, evidenceRes, goalsRes, checkinsRes, activityRes, notificationsRes, wakeUpRes, analyticsRes, motivationImagesRes] =
      await Promise.all([
        this.db.from('tasks').select('*').eq('user_id', userId),
        this.db.from('task_occurrences').select('*').eq('user_id', userId),
        this.db.from('task_evidence').select('*').eq('user_id', userId),
        this.db.from('goals').select('*').eq('user_id', userId),
        this.db.from('daily_checkins').select('*').eq('user_id', userId),
        this.db.from('activity_logs').select('*').eq('user_id', userId),
        this.db.from('notifications').select('*').eq('user_id', userId),
        this.db.from('wake_up_logs').select('*').eq('user_id', userId),
        this.db.from('analytics_reports').select('*').eq('user_id', userId),
        this.db.from('motivation_images').select('*').eq('user_id', userId),
      ]);
    for (const res of [tasksRes, occRes, evidenceRes, goalsRes, checkinsRes, activityRes, notificationsRes, wakeUpRes, analyticsRes, motivationImagesRes]) {
      if (res.error) throw new Error('Không thể xuất dữ liệu: ' + res.error.message);
    }

    const goals = (goalsRes.data ?? []).map(goalRowToDomain);
    const goalIds = goals.map((g) => g.id);
    let milestones: GoalMilestone[] = [];
    if (goalIds.length > 0) {
      const { data: msData, error: msErr } = await this.db.from('goal_milestones').select('*').in('goal_id', goalIds);
      if (msErr) throw new Error('Không thể xuất dữ liệu cột mốc: ' + msErr.message);
      milestones = (msData ?? []).map(milestoneRowToDomain);
    }

    return {
      exportedAt: nowISO(),
      userId,
      preferences,
      tasks: (tasksRes.data ?? []).map(taskRowToDomain),
      occurrences: (occRes.data ?? []).map(occRowToDomain),
      evidence: (evidenceRes.data ?? []).map(evidenceRowToDomain),
      goals,
      milestones,
      motivationProfile,
      motivationImages: (motivationImagesRes.data ?? []).map(motivationImageRowToDomain),
      checkins: (checkinsRes.data ?? []).map(checkinRowToDomain),
      activityLog: (activityRes.data ?? []).map(activityRowToDomain),
      notifications: (notificationsRes.data ?? []).map(notificationRowToDomain),
      wakeUpLogs: (wakeUpRes.data ?? []).map(wakeUpLogRowToDomain),
      analyticsReports: (analyticsRes.data ?? []).map(analyticsReportRowToDomain),
    };
  }

  async deleteAllUserData(userId: string): Promise<void> {
    // Logged BEFORE the wipe. activity_logs is deliberately NOT included in
    // the deletes below — it stays the one immutable record that this
    // happened (same append-only role it already has everywhere else).
    await this.logActivity({
      userId,
      source: 'system',
      action: 'user_data_deleted',
      entityType: null,
      entityId: null,
      details: {},
    });

    await this.bestEffortDeleteAllStorageForUser(userId);

    // tasks/goals cascade to occurrences+evidence / milestones respectively
    // (on delete cascade — supabase/migrations/0001_init.sql), so deleting
    // those two is enough for their whole subtree.
    const deletes = await Promise.all([
      this.db.from('tasks').delete().eq('user_id', userId),
      this.db.from('goals').delete().eq('user_id', userId),
      this.db.from('motivation_images').delete().eq('user_id', userId),
      this.db.from('daily_checkins').delete().eq('user_id', userId),
      this.db.from('wake_up_logs').delete().eq('user_id', userId),
      this.db.from('analytics_reports').delete().eq('user_id', userId),
      this.db.from('notifications').delete().eq('user_id', userId),
      this.db.from('push_subscriptions').delete().eq('user_id', userId),
    ]);
    const firstError = deletes.find((r) => r.error);
    if (firstError?.error) throw new Error('Xóa dữ liệu thất bại: ' + firstError.error.message);

    // Preferences & motivation profile are singleton rows (primary key =
    // user_id) — reset to defaults instead of deleting, so the app keeps
    // working immediately without needing to re-create either row.
    await this.db.from('user_preferences').update(defaultPreferencesRow(userId)).eq('user_id', userId);
    await this.db
      .from('motivation_profiles')
      .update({
        ultimate_dream: '',
        who_i_want_to_become: '',
        biggest_goal: '',
        reasons_to_keep_going: '',
        core_values: '',
        reminders_to_self: '',
      })
      .eq('user_id', userId);
  }

  /** Lists are bounded to 1000 entries per folder (Supabase Storage's own
   * page-size default) — more than enough for this project's scale, but
   * worth knowing if it is ever adapted for much heavier per-user storage
   * use. A failure here must never block the DB wipe the user asked for. */
  private async bestEffortDeleteAllStorageForUser(userId: string): Promise<void> {
    try {
      for (const bucket of [MOTIVATION_BUCKET, CUSTOM_BG_BUCKET]) {
        const { data } = await this.db.storage.from(bucket).list(userId, { limit: 1000 });
        const paths = (data ?? []).map((f) => `${userId}/${f.name}`);
        if (paths.length > 0) await this.db.storage.from(bucket).remove(paths);
      }
      const { data: occFolders } = await this.db.storage.from(EVIDENCE_BUCKET).list(userId, { limit: 1000 });
      for (const folder of occFolders ?? []) {
        const subPath = `${userId}/${folder.name}`;
        const { data: files } = await this.db.storage.from(EVIDENCE_BUCKET).list(subPath, { limit: 1000 });
        const filePaths = (files ?? []).map((f) => `${subPath}/${f.name}`);
        if (filePaths.length > 0) await this.db.storage.from(EVIDENCE_BUCKET).remove(filePaths);
      }
    } catch {
      // Best-effort only — see method doc comment above.
    }
  }
}

// --- helpers ---------------------------------------------------------------

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function mapAuthError(message: string, code?: string, status?: number): string {
  const authCode = (code ?? '').toLowerCase();

  if (authCode === 'email_address_invalid' || /email address .* is invalid/i.test(message)) {
    return 'Tên đăng nhập/email nội bộ không hợp lệ. Hãy cập nhật ứng dụng lên bản mới nhất và kiểm tra cấu hình Auth.';
  }
  if (authCode === 'email_not_confirmed' || /email not confirmed|not confirmed/i.test(message)) {
    return 'Tài khoản chưa được xác nhận. Với chế độ đăng nhập bằng tên người dùng, quản trị viên cần tắt Confirm email trong Supabase Auth.';
  }
  if (authCode === 'over_email_send_rate_limit' || /over_email_send_rate_limit|email rate limit|for security purposes|only request this once/i.test(message)) {
    return 'Supabase đang giới hạn gửi email xác nhận. Hãy tắt Confirm email trong Supabase Auth để dùng đăng nhập bằng tên người dùng.';
  }
  if (authCode === 'over_request_rate_limit' || status === 429 || /too many requests/i.test(message)) {
    return 'Supabase đang giới hạn tạm thời số lần đăng nhập. Đợi khoảng 60 giây rồi thử lại; không cần nhập lại liên tục.';
  }
  if (/invalid login credentials|invalid_credentials/i.test(message)) return 'Tên đăng nhập/email hoặc mật khẩu không đúng.';
  if (/already registered|already been registered|user already exists/i.test(message)) {
    return 'Tên đăng nhập này đã được đăng ký.';
  }
  if (/signup.*disabled|signups not allowed/i.test(message)) return 'Đăng ký mới đang bị tắt. Vui lòng liên hệ quản trị viên.';
  if (/password.*(weak|short)|at least \d+ characters/i.test(message)) return 'Mật khẩu chưa đủ mạnh. Vui lòng dùng ít nhất 6 ký tự.';
  if (/invalid email/i.test(message)) return 'Email đăng nhập không hợp lệ.';
  return message;
}

export function isAuthRateLimitError(message: string): boolean {
  return /giới hạn tạm thời|giới hạn gửi email|thao tác quá nhanh|rate limit|too many requests|429|for security purposes|only request this once/i.test(message);
}

function defaultPreferencesRow(userId: string) {
  return {
    user_id: userId,
    timezone: DEFAULT_TIMEZONE,
    color_mode: 'dark',
    theme: 'ocean',
    custom_background: null,
    daily_review_time: '21:30',
    wake_up: {
      enabled: false,
      expectedTime: '06:30',
      confirmWindowMinutes: 30,
      challengeEnabled: false,
      challengeDifficulty: 'easy',
      snoozeAllowed: true,
    },
    notification_prefs: {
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
  };
}

export function prefsRowToDomain(row: any): UserPreferences {
  return {
    userId: row.user_id,
    timezone: row.timezone,
    colorMode: row.color_mode,
    theme: row.theme,
    customBackground: row.custom_background,
    dailyReviewTime: row.daily_review_time,
    wakeUp: row.wake_up,
    notificationPrefs: row.notification_prefs,
    updatedAt: row.updated_at ?? nowISO(),
  };
}
function prefsDomainToRow(p: Partial<UserPreferences>) {
  const row: Record<string, unknown> = {};
  if (p.timezone !== undefined) row.timezone = p.timezone;
  if (p.colorMode !== undefined) row.color_mode = p.colorMode;
  if (p.theme !== undefined) row.theme = p.theme;
  if (p.customBackground !== undefined) row.custom_background = p.customBackground;
  if (p.dailyReviewTime !== undefined) row.daily_review_time = p.dailyReviewTime;
  if (p.wakeUp !== undefined) row.wake_up = p.wakeUp;
  if (p.notificationPrefs !== undefined) row.notification_prefs = p.notificationPrefs;
  return row;
}

export function taskRowToDomain(row: any): Task {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description ?? '',
    category: row.category ?? '',
    priority: row.priority,
    kind: row.kind,
    scheduledDate: row.scheduled_date ?? undefined,
    startTime: row.start_time ?? undefined,
    endTime: row.end_time ?? undefined,
    estimatedDurationMinutes: row.estimated_duration_minutes ?? undefined,
    dueDate: row.due_date,
    recurrence: {
      ...(row.recurrence && typeof row.recurrence === 'object' && !Array.isArray(row.recurrence)
        ? row.recurrence
        : {}),
      // The dedicated column is the canonical source for legacy rows whose
      // JSON recurrence field predates the current format or is empty.
      kind: row.kind,
    },
    notification: row.notification ?? { enabled: false },
    requiresEvidence: row.requires_evidence,
    isArchived: row.is_archived,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function taskDomainToRow(t: Partial<Task>) {
  const row: Record<string, unknown> = {};
  if (t.userId !== undefined) row.user_id = t.userId;
  if (t.title !== undefined) row.title = t.title;
  if (t.description !== undefined) row.description = t.description;
  if (t.category !== undefined) row.category = t.category;
  if (t.priority !== undefined) row.priority = t.priority;
  if (t.kind !== undefined) row.kind = t.kind;
  if (t.scheduledDate !== undefined) row.scheduled_date = t.scheduledDate;
  if (t.startTime !== undefined) row.start_time = t.startTime;
  if (t.endTime !== undefined) row.end_time = t.endTime;
  if (t.estimatedDurationMinutes !== undefined) row.estimated_duration_minutes = t.estimatedDurationMinutes;
  if (t.dueDate !== undefined) row.due_date = t.dueDate;
  if (t.recurrence !== undefined) row.recurrence = t.recurrence;
  if (t.notification !== undefined) row.notification = t.notification;
  if (t.requiresEvidence !== undefined) row.requires_evidence = t.requiresEvidence;
  if (t.isArchived !== undefined) row.is_archived = t.isArchived;
  return row;
}

export function occRowToDomain(row: any): TaskOccurrence {
  return {
    id: row.id,
    taskId: row.task_id,
    userId: row.user_id,
    occurrenceDate: row.occurrence_date,
    sourceOccurrenceDate: row.source_occurrence_date ?? row.occurrence_date,
    reportDeadline: row.report_deadline == null ? null : String(row.report_deadline).slice(0, 5),
    status: row.status,
    priority: row.priority,
    scheduledStart: row.scheduled_start,
    scheduledEnd: row.scheduled_end,
    actualStart: row.actual_start,
    actualEnd: row.actual_end,
    note: row.note ?? '',
    evidenceRequired: row.evidence_required,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function occDomainToRow(o: Partial<TaskOccurrence>) {
  const row: Record<string, unknown> = {};
  if (o.occurrenceDate !== undefined) row.occurrence_date = o.occurrenceDate;
  if (o.status !== undefined) row.status = o.status;
  if (o.priority !== undefined) row.priority = o.priority;
  if (o.scheduledStart !== undefined) row.scheduled_start = o.scheduledStart;
  if (o.scheduledEnd !== undefined) row.scheduled_end = o.scheduledEnd;
  if (o.actualStart !== undefined) row.actual_start = o.actualStart;
  if (o.actualEnd !== undefined) row.actual_end = o.actualEnd;
  if (o.note !== undefined) row.note = o.note;
  if (o.evidenceRequired !== undefined) row.evidence_required = o.evidenceRequired;
  return row;
}

function evidenceRowToDomain(row: any): TaskEvidence {
  return {
    id: row.id,
    occurrenceId: row.occurrence_id,
    userId: row.user_id,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    note: row.note ?? '',
    createdAt: row.created_at,
  };
}

export function goalRowToDomain(row: any): Goal {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description ?? '',
    reason: row.reason ?? '',
    timeframe: row.timeframe,
    priority: row.priority,
    dueDate: row.due_date,
    status: row.status,
    progressPercent: row.progress_percent,
    remindDaily: row.remind_daily,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}
function goalDomainToRow(g: Partial<Goal>) {
  const row: Record<string, unknown> = {};
  if (g.userId !== undefined) row.user_id = g.userId;
  if (g.title !== undefined) row.title = g.title;
  if (g.description !== undefined) row.description = g.description;
  if (g.reason !== undefined) row.reason = g.reason;
  if (g.timeframe !== undefined) row.timeframe = g.timeframe;
  if (g.priority !== undefined) row.priority = g.priority;
  if (g.dueDate !== undefined) row.due_date = g.dueDate;
  if (g.status !== undefined) row.status = g.status;
  if (g.remindDaily !== undefined) row.remind_daily = g.remindDaily;
  if (g.completedAt !== undefined) row.completed_at = g.completedAt;
  return row;
}

function milestoneRowToDomain(row: any): GoalMilestone {
  return {
    id: row.id,
    goalId: row.goal_id,
    title: row.title,
    targetDate: row.target_date,
    isDone: row.is_done,
    completedAt: row.completed_at,
    order: row.order_index,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function milestoneDomainToRow(m: Partial<GoalMilestone>) {
  const row: Record<string, unknown> = {};
  if (m.goalId !== undefined) row.goal_id = m.goalId;
  if (m.title !== undefined) row.title = m.title;
  if (m.targetDate !== undefined) row.target_date = m.targetDate;
  if (m.isDone !== undefined) row.is_done = m.isDone;
  if (m.order !== undefined) row.order_index = m.order;
  return row;
}

function motivationRowToDomain(row: any): MotivationProfile {
  return {
    userId: row.user_id,
    ultimateDream: row.ultimate_dream ?? '',
    whoIWantToBecome: row.who_i_want_to_become ?? '',
    biggestGoal: row.biggest_goal ?? '',
    reasonsToKeepGoing: row.reasons_to_keep_going ?? '',
    coreValues: row.core_values ?? '',
    remindersToSelf: row.reminders_to_self ?? '',
    updatedAt: row.updated_at,
  };
}
function motivationDomainToRow(m: Partial<MotivationProfile>) {
  const row: Record<string, unknown> = {};
  if (m.ultimateDream !== undefined) row.ultimate_dream = m.ultimateDream;
  if (m.whoIWantToBecome !== undefined) row.who_i_want_to_become = m.whoIWantToBecome;
  if (m.biggestGoal !== undefined) row.biggest_goal = m.biggestGoal;
  if (m.reasonsToKeepGoing !== undefined) row.reasons_to_keep_going = m.reasonsToKeepGoing;
  if (m.coreValues !== undefined) row.core_values = m.coreValues;
  if (m.remindersToSelf !== undefined) row.reminders_to_self = m.remindersToSelf;
  return row;
}

function motivationImageRowToDomain(row: any): MotivationImage {
  return {
    id: row.id,
    userId: row.user_id,
    storagePath: row.storage_path,
    caption: row.caption ?? '',
    positionX: row.position_x,
    positionY: row.position_y,
    width: row.width,
    height: row.height,
    zIndex: row.z_index,
    createdAt: row.created_at,
  };
}
function motivationImageDomainToRow(m: Partial<MotivationImage>) {
  const row: Record<string, unknown> = {};
  if (m.caption !== undefined) row.caption = m.caption;
  if (m.positionX !== undefined) row.position_x = m.positionX;
  if (m.positionY !== undefined) row.position_y = m.positionY;
  if (m.width !== undefined) row.width = m.width;
  if (m.height !== undefined) row.height = m.height;
  if (m.zIndex !== undefined) row.z_index = m.zIndex;
  return row;
}

function checkinRowToDomain(row: any): DailyCheckin {
  return {
    id: row.id,
    userId: row.user_id,
    checkinDate: row.checkin_date,
    totalPlanned: row.total_planned,
    totalCompleted: row.total_completed,
    totalNotCompleted: row.total_not_completed,
    totalSkipped: row.total_skipped,
    completionRate: row.completion_rate,
    noTaskCompleted: row.no_task_completed,
    highlights: row.highlights ?? '',
    personalNote: row.personal_note ?? '',
    entries: row.entries ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function checkinDomainToRow(c: Partial<DailyCheckin>) {
  return {
    user_id: c.userId,
    checkin_date: c.checkinDate,
    total_planned: c.totalPlanned,
    total_completed: c.totalCompleted,
    total_not_completed: c.totalNotCompleted,
    total_skipped: c.totalSkipped,
    completion_rate: c.completionRate,
    no_task_completed: c.noTaskCompleted,
    highlights: c.highlights,
    personal_note: c.personalNote,
    entries: c.entries,
  };
}

function activityRowToDomain(row: any): ActivityLogEntry {
  return {
    id: row.id,
    userId: row.user_id,
    source: row.source,
    action: row.action,
    entityType: row.entity_type ?? null,
    entityId: row.entity_id ?? null,
    details: row.details ?? {},
    createdAt: row.created_at,
  };
}

function analyticsReportRowToDomain(row: any): AnalyticsReport {
  return {
    id: row.id,
    userId: row.user_id,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    generatedAt: row.generated_at ?? nowISO(),
    metrics: row.metrics,
    aiSummary: row.ai_summary ?? null,
  };
}

export function notificationRowToDomain(row: any): AppNotification {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    title: row.title,
    body: row.body ?? '',
    relatedEntityId: row.related_entity_id ?? null,
    isRead: row.is_read,
    deliveryStatus: row.delivery_status,
    dedupeKey: row.dedupe_key,
    createdAt: row.created_at,
  };
}

export function wakeUpLogRowToDomain(row: any): WakeUpLog {
  return {
    id: row.id,
    userId: row.user_id,
    logDate: row.log_date,
    expectedTime: row.expected_time,
    confirmedAt: row.confirmed_at ?? null,
    challengePassed: row.challenge_passed ?? null,
    attempts: row.attempts ?? 0,
    createdAt: row.created_at,
  };
}
