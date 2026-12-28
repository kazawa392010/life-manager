// ===========================================================================
// Scheduled notifications dispatcher — feature_9_notification_system
// (Phase 3). Registered as a Cloudflare Cron Trigger (see the Cloudflare Worker Cron Trigger,
// `schedule = "*/15 * * * *"` — every 15 minutes, UTC).
//
// Unlike functions/api/ai-assistant.ts, this function DOES query
// Supabase directly (with the service-role key) rather than taking a
// client-built context: there is no "client" here — nobody has the app
// open — so this is the one place in the whole app that is allowed to
// re-derive what src/features/notifications/useNotifications.ts normally
// computes. To avoid the exact drift risk flagged for src/lib/recurrence.ts
// vs. the SQL RPC (see PROJECT_STATUS.md "Nợ kỹ thuật"), this reuses the
// SAME pure `buildDueNotifications` (src/lib/notificationEngine.ts) the
// frontend uses, and the same Supabase row->domain mappers
// (src/lib/dataClient/supabase.ts) — nothing about "what counts as due" is
// redefined here.
//
// What IS specific to this function: writing the resulting notifications
// (upsert, respecting the same `unique(user_id, dedupe_key)` the frontend
// relies on) and, for whichever ones are genuinely new, sending a real Web
// Push to every subscription on file via the `web-push` library — the part
// that only this backend can do, since the frontend has no VAPID private
// key and no reason to.
//
// Requires on Cloudflare: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (a mailto: or https:
// contact URL — see .env.example / DEPLOYMENT.md). Missing any of these
// returns 501 rather than silently doing nothing — the same honesty
// convention as ai-assistant.ts.
//
// Batching: Cloudflare Cron Triggers have an execution time limit, and
// this does one small round-trip of queries PER user (tasks, occurrences,
// goals, today's wake-up log). DEFAULT_USER_BATCH_LIMIT (overridable via
// NOTIFY_USER_BATCH_LIMIT) caps how many user_preferences rows one
// invocation processes, so beyond that count this keeps a `user_id`
// watermark (Phase 4 tech debt item, now implemented) in the
// `scheduler_state` table: each run orders by `user_id`, starts just past
// wherever the previous run left off, and wraps back to the beginning once
// it reaches the end — so across enough 15-minute runs, every user
// eventually gets a turn no matter how many there are. A single run can
// still only get through one batch's worth of users, so the more users exist
// beyond that, the longer the worst-case delay before any one of them gets
// a given turn — fine for the user counts this project is actually built
// for, but worth knowing if it ever needs to scale further (at which point
// sharding by, say, timezone bucket would help more than raising the limit).
// ===========================================================================

import { buildDueNotifications, type NotificationCandidate } from '../../src/lib/notificationEngine';
import {
  goalRowToDomain,
  occRowToDomain,
  prefsRowToDomain,
  taskRowToDomain,
  wakeUpLogRowToDomain,
} from '../../src/lib/dataClient/supabase';
import { addDaysISO, combineDateTimeInTimezone, toISODateInTimezone } from '../../src/lib/dates';
import { datesForTask } from '../../src/lib/recurrence';
import type { Goal, Task, TaskOccurrence } from '../../src/types';

// Overridable via env (read inside the Cloudflare Pages environment
// here) rather than a hardcoded module constant, purely so tests can exercise
// the "a full batch was returned, so save a cursor rather than wrapping
// around" branch with a handful of fixture rows instead of 200 — see
// tests/notifyScheduledFunction.test.ts "cursor pagination".
const DEFAULT_USER_BATCH_LIMIT = 200;
const OCCURRENCE_DAYS_BACK = 14;
const OCCURRENCE_DAYS_FORWARD = 1;
const CURSOR_KEY = 'notify_scheduled_last_user_id';

interface Env {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  NOTIFY_USER_BATCH_LIMIT?: string;
  SCHEDULER_SECRET?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

function json(statusCode: number, body: unknown): Response {
  return Response.json(body, {
    status: statusCode,
    headers: { 'Cache-Control': 'no-store' },
  });
}

// `db` here is whatever createClient() from @supabase/supabase-js returns —
// typed loosely (not SupabaseClient) because this function also runs
// against the test suite's hand-rolled mock (see
// tests/notifyScheduledFunction.test.ts), which doesn't implement the full
// type. Both loadCursor and saveCursor are best-effort: if `scheduler_state`
// is ever unreachable (e.g. the migration hasn't been applied yet), this
// degrades to "no pagination" — always starting from the top of
// user_preferences — rather than failing the whole notification run.
async function loadCursor(db: { from: (t: string) => any }): Promise<string | null> {
  try {
    const { data } = await db.from('scheduler_state').select('value').eq('key', CURSOR_KEY).maybeSingle();
    const value = data?.value as { lastUserId?: string } | null | undefined;
    return value?.lastUserId ?? null;
  } catch {
    return null;
  }
}

async function saveCursor(db: { from: (t: string) => any }, lastUserId: string | null): Promise<void> {
  try {
    await db
      .from('scheduler_state')
      .upsert({ key: CURSOR_KEY, value: { lastUserId }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  } catch {
    // Best-effort — see loadCursor's doc comment.
  }
}

interface PushPayloadOut {
  title: string;
  body: string;
  category: string;
  relatedEntityId: string | null;
  notificationId: string;
}

async function dispatchScheduledNotifications(env: Env) {
  const supabaseUrl = env.SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const vapidPublicKey = env.VAPID_PUBLIC_KEY;
  const vapidPrivateKey = env.VAPID_PRIVATE_KEY;
  const vapidSubject = env.VAPID_SUBJECT;

  if (!supabaseUrl || !serviceRoleKey) {
    return json(501, {
      error:
        'Chưa cấu hình Supabase (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) nên không có dữ liệu người dùng thật để xử lý. Xem Cloudflare Pages settings.',
    });
  }
  if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return json(501, {
      error:
        'Chưa cấu hình VAPID key (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT) nên không thể gửi Web Push. Chạy `npx web-push generate-vapid-keys` rồi xem DEPLOYMENT.md.',
    });
  }

  const { createClient } = await import('@supabase/supabase-js');
  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const db = createClient(supabaseUrl, serviceRoleKey);
  const userBatchLimit = Number(env.NOTIFY_USER_BATCH_LIMIT) || DEFAULT_USER_BATCH_LIMIT;

  const cursor = await loadCursor(db);
  let prefQuery = db.from('user_preferences').select('*').order('user_id', { ascending: true }).limit(userBatchLimit);
  if (cursor) prefQuery = prefQuery.gt('user_id', cursor);
  const { data: prefRows, error: prefError } = await prefQuery;
  if (prefError) {
    return json(500, { error: 'Không thể tải danh sách tuỳ chọn người dùng: ' + prefError.message });
  }

  let notificationsCreated = 0;
  let pushSent = 0;
  let pushFailed = 0;
  let expiredSubscriptionsRemoved = 0;
  const errors: string[] = [];

  for (const prefRow of prefRows ?? []) {
    try {
      const prefs = prefsRowToDomain(prefRow);
      const userId = prefRow.user_id as string;
      const today = toISODateInTimezone(new Date(), prefs.timezone);
      const rangeStart = addDaysISO(today, -OCCURRENCE_DAYS_BACK);
      const rangeEnd = addDaysISO(today, OCCURRENCE_DAYS_FORWARD);

      const [tasksRes, occRes, sourceOccRes, goalsRes, wakeUpLogRes] = await Promise.all([
        db.from('tasks').select('*').eq('user_id', userId).eq('is_archived', false),
        db
          .from('task_occurrences')
          .select('*')
          .eq('user_id', userId)
          .gte('occurrence_date', rangeStart)
          .lte('occurrence_date', rangeEnd),
        db
          .from('task_occurrences')
          .select('id,task_id,source_occurrence_date')
          .eq('user_id', userId)
          .gte('source_occurrence_date', rangeStart)
          .lte('source_occurrence_date', rangeEnd),
        db.from('goals').select('*').eq('user_id', userId).eq('status', 'active'),
        db.from('wake_up_logs').select('*').eq('user_id', userId).eq('log_date', today).maybeSingle(),
      ]);
      if (tasksRes.error || occRes.error || sourceOccRes.error || goalsRes.error || wakeUpLogRes.error) {
        errors.push(
          `user ${userId}: ${tasksRes.error?.message || occRes.error?.message || sourceOccRes.error?.message || goalsRes.error?.message || wakeUpLogRes.error?.message}`,
        );
        continue;
      }

      const tasks: Task[] = (tasksRes.data ?? []).map(taskRowToDomain);
      const existingSourceKeys = new Set(
        (sourceOccRes.data ?? []).map((row: any) => `${row.task_id}|${row.source_occurrence_date}`),
      );
      const missingOccurrences = tasks.flatMap((task) =>
        datesForTask(task, rangeStart, rangeEnd, prefs.timezone)
          .filter((date) => !existingSourceKeys.has(`${task.id}|${date}`))
          .map((date) => ({
            task_id: task.id,
            user_id: userId,
            occurrence_date: date,
            source_occurrence_date: date,
            status: 'pending',
            priority: task.priority,
            scheduled_start: task.startTime
              ? combineDateTimeInTimezone(date, task.startTime, prefs.timezone)
              : null,
            scheduled_end: task.endTime
              ? combineDateTimeInTimezone(date, task.endTime, prefs.timezone)
              : null,
            evidence_required: task.requiresEvidence,
          })),
      );

      let generatedOccurrenceRows: any[] = [];
      if (missingOccurrences.length > 0) {
        const { data, error: generationError } = await db
          .from('task_occurrences')
          .upsert(missingOccurrences, {
            onConflict: 'task_id,source_occurrence_date',
            ignoreDuplicates: true,
          })
          .select('*');
        if (generationError) {
          errors.push(`user ${userId}: occurrence generation failed: ${generationError.message}`);
        } else {
          generatedOccurrenceRows = data ?? [];
        }
      }

      const occurrences: TaskOccurrence[] = [
        ...(occRes.data ?? []),
        ...generatedOccurrenceRows,
      ].map(occRowToDomain)
        .filter((occurrence) => occurrence.occurrenceDate >= rangeStart && occurrence.occurrenceDate <= rangeEnd);
      const goals: Goal[] = (goalsRes.data ?? []).map(goalRowToDomain);
      const wakeUpLog = wakeUpLogRes.data ? wakeUpLogRowToDomain(wakeUpLogRes.data) : null;

      const candidates: NotificationCandidate[] = buildDueNotifications({
        now: new Date(),
        timezone: prefs.timezone,
        prefs: prefs.notificationPrefs,
        dailyReviewTime: prefs.dailyReviewTime,
        wakeUp: {
          enabled: prefs.wakeUp.enabled,
          expectedTime: prefs.wakeUp.expectedTime,
          confirmedToday: Boolean(wakeUpLog?.confirmedAt),
        },
        tasks,
        occurrences,
        goals,
      });
      if (candidates.length === 0) continue;

      // `ignoreDuplicates` means PostgREST returns ONLY the rows that were
      // actually inserted just now — exactly the "genuinely new, worth a
      // push" set (see src/lib/dataClient/supabase.ts createNotificationIfAbsent
      // for the same pattern used client-side).
      const { data: inserted, error: insertError } = await db
        .from('notifications')
        .upsert(
          candidates.map((c) => ({
            user_id: userId,
            category: c.category,
            title: c.title,
            body: c.body,
            related_entity_id: c.relatedEntityId,
            delivery_status: 'pending',
            dedupe_key: c.dedupeKey,
          })),
          { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
        )
        .select('*');
      if (insertError) {
        errors.push(`user ${userId}: ${insertError.message}`);
        continue;
      }
      notificationsCreated += inserted?.length ?? 0;
      if (!inserted || inserted.length === 0) continue;

      const { data: subs, error: subsError } = await db
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', userId);
      if (subsError || !subs || subs.length === 0) continue;

      for (const notifRow of inserted) {
        const payload: PushPayloadOut = {
          title: notifRow.title,
          body: notifRow.body ?? '',
          category: notifRow.category,
          relatedEntityId: notifRow.related_entity_id ?? null,
          notificationId: notifRow.id,
        };
        let anySent = false;
        for (const sub of subs) {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: sub.keys as { p256dh: string; auth: string } },
              JSON.stringify(payload),
            );
            anySent = true;
            pushSent++;
          } catch (e: unknown) {
            const statusCode = (e as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
              expiredSubscriptionsRemoved++;
            } else {
              pushFailed++;
            }
          }
        }
        await db
          .from('notifications')
          .update({ delivery_status: anySent ? 'sent' : 'failed' })
          .eq('id', notifRow.id);
      }
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  // A full batch means there may be more users past it — save a watermark
  // so the next run picks up where this one left off. Anything short of a
  // full batch means we reached the end of the table — wrap back to the
  // start next time rather than returning nothing forever after.
  const reachedEndOfUsers = !prefRows || prefRows.length < userBatchLimit;
  const lastProcessedUserId = prefRows && prefRows.length > 0 ? (prefRows[prefRows.length - 1].user_id as string) : null;
  await saveCursor(db, reachedEndOfUsers ? null : lastProcessedUserId);

  // Never claim exact-second delivery — a 15-minute schedule means "due"
  // notifications can surface up to ~15 minutes late by design.
  return json(200, {
    usersProcessed: prefRows?.length ?? 0,
    notificationsCreated,
    pushSent,
    pushFailed,
    expiredSubscriptionsRemoved,
    errors: errors.slice(0, 20),
  });
}

/** Private endpoint called only by the Cloudflare Cron Worker. */
export const onRequestPost = async ({ request, env }: PagesContext): Promise<Response> => {
  const expected = env.SCHEDULER_SECRET;
  const supplied = request.headers.get('authorization') ?? '';
  if (!expected || supplied !== `Bearer ${expected}`) {
    return json(401, { error: 'Unauthorized' });
  }
  return dispatchScheduledNotifications(env);
};
