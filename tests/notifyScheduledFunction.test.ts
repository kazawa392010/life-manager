import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mocked before the function module is imported so its dynamic
// `await import('@supabase/supabase-js')` / `await import('web-push')`
// resolve to these mocks. Both are mutable so each test can point them at
// its own fixtures without re-registering the mock factory (same pattern as
// tests/aiAssistantFunction.test.ts's getUserMock).
let dbMock: ReturnType<typeof makeDb>;
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => dbMock,
}));

const webpushSendMock = vi.fn();
const webpushSetVapidMock = vi.fn();
vi.mock('web-push', () => ({
  default: {
    setVapidDetails: (...args: unknown[]) => webpushSetVapidMock(...args),
    sendNotification: (...args: unknown[]) => webpushSendMock(...args),
  },
}));

import { onRequestPost as pagesNotifyHandler } from '../functions/api/notify-scheduled';

async function handler() {
  return pagesNotifyHandler({
    request: new Request('https://life-manager.test/api/notify-scheduled', {
      method: 'POST',
      headers: { authorization: 'Bearer test-scheduler-secret' },
    }),
    env: {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
      VAPID_SUBJECT: process.env.VAPID_SUBJECT,
      NOTIFY_USER_BATCH_LIMIT: process.env.NOTIFY_USER_BATCH_LIMIT,
      SCHEDULER_SECRET: 'test-scheduler-secret',
    },
  });
}

// --- A minimal fake of the chainable supabase-js query builder --------------
// Every method (select/eq/gte/lte/limit/upsert/update/delete) just returns
// the same object so any call order the real code uses keeps working; the
// object is also "thenable" so `await db.from(...).select()...` resolves to
// whatever `result` this particular from() call was queued with.
function chain(result: unknown) {
  const obj: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'gte', 'lte', 'gt', 'order', 'limit', 'upsert', 'update', 'delete']) {
    obj[m] = vi.fn(() => obj);
  }
  obj.maybeSingle = vi.fn(async () => result);
  obj.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return obj;
}

/** `queues['tasks']` etc: one queued `{data, error}` result per call to
 * `db.from('tasks')`, consumed in order — e.g. `notifications` is queued
 * twice per user: once for the upsert+select, once per created notification
 * for the delivery_status update.
 *
 * `scheduler_state` (Phase 4 — notify-scheduled's own pagination cursor) is
 * special-cased: tests that don't care about pagination don't have to queue
 * it at all — it default to "no cursor saved yet" for a read and "write
 * succeeded" for a write, matching loadCursor/saveCursor's own best-effort
 * fallback. Tests that DO care about pagination (see the cursor describe
 * block below) queue it explicitly like any other table.
 *
 * `chainsByTable` records every chain object `from()` ever handed out, in
 * call order, so a test can assert on e.g. which arguments `.gt()` or
 * `.order()` was called with for a particular `db.from('user_preferences')`
 * call — the real query-builder calls carry no other observable trace. */
function makeDb(queues: Record<string, unknown[]>) {
  const chainsByTable: Record<string, ReturnType<typeof chain>[]> = {};
  return {
    chainsByTable,
    from: vi.fn((table: string) => {
      const queue = queues[table];
      const obj =
        !queue || queue.length === 0
          ? table === 'scheduler_state' || table === 'task_occurrences'
            ? chain({ data: null, error: null })
            : (() => {
                throw new Error(`test setup error: no queued response left for table "${table}"`);
              })()
          : chain(queue.shift());
      (chainsByTable[table] ??= []).push(obj);
      return obj;
    }),
  };
}

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
  process.env.VAPID_PUBLIC_KEY = 'public-key';
  process.env.VAPID_PRIVATE_KEY = 'private-key';
  process.env.VAPID_SUBJECT = 'mailto:test@example.com';
  webpushSendMock.mockReset();
  webpushSetVapidMock.mockReset();
});

// A single user with one task overdue since yesterday (in UTC, to match the
// `timezone: 'UTC'` preference below) and nothing else that could also fire
// (wake-up disabled, no goals, review time set late enough in the day that
// daily_review/unconfirmed_tasks/weekly_summary don't also trigger).
const TODAY = new Date().toISOString().slice(0, 10);
const YESTERDAY = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

function prefRow(overrides: Record<string, unknown> = {}) {
  return {
    user_id: 'user-1',
    timezone: 'UTC',
    color_mode: 'auto',
    theme: 'default',
    custom_background: null,
    daily_review_time: '23:59',
    wake_up: {
      enabled: false,
      expectedTime: '07:00',
      confirmWindowMinutes: 30,
      challengeEnabled: false,
      challengeDifficulty: 'easy',
      snoozeAllowed: true,
    },
    notification_prefs: { masterEnabled: true, quietHoursStart: null, quietHoursEnd: null, categories: {} },
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

const TASK_ROW = {
  id: 'task-1',
  user_id: 'user-1',
  title: 'Uống thuốc',
  description: '',
  category: '',
  priority: 'medium',
  kind: 'once',
  scheduled_date: null,
  start_time: null,
  end_time: null,
  estimated_duration_minutes: null,
  due_date: null,
  recurrence: { kind: 'once' },
  notification: { enabled: false },
  requires_evidence: false,
  is_archived: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const OVERDUE_OCC_ROW = {
  id: 'occ-1',
  task_id: 'task-1',
  user_id: 'user-1',
  occurrence_date: YESTERDAY,
  status: 'pending',
  priority: 'medium',
  scheduled_start: null,
  scheduled_end: null,
  actual_start: null,
  actual_end: null,
  note: '',
  evidence_required: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const PUSH_SUB_ROW = {
  id: 'sub-1',
  user_id: 'user-1',
  endpoint: 'https://push.example/abc',
  keys: { p256dh: 'p256dh-value', auth: 'auth-value' },
};

describe('notify-scheduled handler — configuration gate', () => {
  it('returns 501 honestly when Supabase env vars are missing', async () => {
    delete process.env.SUPABASE_URL;
    const res = await handler();
    expect(res.status).toBe(501);
    expect((await res.json()).error).toMatch(/SUPABASE_URL/);
  });

  it('returns 501 honestly when VAPID env vars are missing', async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    const res = await handler();
    expect(res.status).toBe(501);
    expect((await res.json()).error).toMatch(/VAPID/);
    expect(webpushSetVapidMock).not.toHaveBeenCalled();
  });
});

describe('notify-scheduled handler — one user, nothing due', () => {
  it('does not create a notification or send any push when nothing is due', async () => {
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow()], error: null }],
      tasks: [{ data: [], error: null }],
      task_occurrences: [{ data: [], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
    });

    const res = await handler();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.usersProcessed).toBe(1);
    expect(body.notificationsCreated).toBe(0);
    expect(body.pushSent).toBe(0);
    expect(webpushSendMock).not.toHaveBeenCalled();
  });
});

describe('notify-scheduled handler — recurrence generation', () => {
  it('creates missing weekly occurrences from the shared recurrence engine while the app is closed', async () => {
    // Include every weekday so the fixture is deterministic across UTC/local midnight boundaries.
    const weekdays = [0, 1, 2, 3, 4, 5, 6];
    dbMock = makeDb({
      user_preferences: [{
        data: [prefRow({ notification_prefs: { masterEnabled: false, quietHoursStart: null, quietHoursEnd: null, categories: {} } })],
        error: null,
      }],
      tasks: [{
        data: [{
          ...TASK_ROW,
          kind: 'weekly',
          recurrence: { kind: 'weekly', daysOfWeek: weekdays },
          created_at: '2026-01-01T00:00:00.000Z',
        }],
        error: null,
      }],
      task_occurrences: [
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
      ],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
    });

    const res = await handler();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.errors).toEqual([]);
    const occurrenceChains = dbMock.chainsByTable['task_occurrences'];
    expect(occurrenceChains).toHaveLength(3);
    const inserted = occurrenceChains[2].upsert as ReturnType<typeof vi.fn>;
    expect(inserted).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          occurrence_date: TODAY,
          source_occurrence_date: TODAY,
          status: 'pending',
        }),
      ]),
      { onConflict: 'task_id,source_occurrence_date', ignoreDuplicates: true },
    );
  });
});

describe('notify-scheduled handler — one user, one overdue task, one subscription', () => {
  it('creates the notification, sends a real push, and marks it delivered', async () => {
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow()], error: null }],
      tasks: [{ data: [TASK_ROW], error: null }],
      task_occurrences: [{ data: [OVERDUE_OCC_ROW], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
      notifications: [
        {
          data: [
            {
              id: 'notif-1',
              user_id: 'user-1',
              category: 'overdue_task',
              title: 'Công việc quá hạn: Uống thuốc',
              body: `Đã quá hạn từ ngày ${YESTERDAY}.`,
              related_entity_id: 'occ-1',
              delivery_status: 'pending',
              dedupe_key: `overdue_task:occ-1:${TODAY}`,
            },
          ],
          error: null,
        },
        { data: null, error: null }, // the delivery_status update after sending
      ],
      push_subscriptions: [{ data: [PUSH_SUB_ROW], error: null }],
    });
    webpushSendMock.mockResolvedValue(undefined);

    const res = await handler();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.notificationsCreated).toBe(1);
    expect(body.pushSent).toBe(1);
    expect(body.pushFailed).toBe(0);
    expect(body.expiredSubscriptionsRemoved).toBe(0);

    expect(webpushSetVapidMock).toHaveBeenCalledWith('mailto:test@example.com', 'public-key', 'private-key');
    expect(webpushSendMock).toHaveBeenCalledTimes(1);
    const [subscriptionArg, payloadArg] = webpushSendMock.mock.calls[0];
    expect(subscriptionArg).toEqual({ endpoint: PUSH_SUB_ROW.endpoint, keys: PUSH_SUB_ROW.keys });
    const payload = JSON.parse(payloadArg as string);
    expect(payload.notificationId).toBe('notif-1');
    expect(payload.category).toBe('overdue_task');
  });

  it('removes an expired subscription (410) instead of counting it as a failed send', async () => {
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow()], error: null }],
      tasks: [{ data: [TASK_ROW], error: null }],
      task_occurrences: [{ data: [OVERDUE_OCC_ROW], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
      notifications: [
        {
          data: [
            {
              id: 'notif-1',
              user_id: 'user-1',
              category: 'overdue_task',
              title: 'Công việc quá hạn: Uống thuốc',
              body: `Đã quá hạn từ ngày ${YESTERDAY}.`,
              related_entity_id: 'occ-1',
              delivery_status: 'pending',
              dedupe_key: `overdue_task:occ-1:${TODAY}`,
            },
          ],
          error: null,
        },
        { data: null, error: null }, // the delivery_status update, marked 'failed'
      ],
      push_subscriptions: [
        { data: [PUSH_SUB_ROW], error: null },
        { data: null, error: null }, // the delete() of the expired subscription
      ],
    });
    const err = Object.assign(new Error('Gone'), { statusCode: 410 });
    webpushSendMock.mockRejectedValue(err);

    const res = await handler();
    const body = await res.json();
    expect(body.pushSent).toBe(0);
    expect(body.pushFailed).toBe(0);
    expect(body.expiredSubscriptionsRemoved).toBe(1);
  });

  it('does not send push for a genuine delivery failure (not 404/410), and counts it', async () => {
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow()], error: null }],
      tasks: [{ data: [TASK_ROW], error: null }],
      task_occurrences: [{ data: [OVERDUE_OCC_ROW], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
      notifications: [
        {
          data: [
            {
              id: 'notif-1',
              user_id: 'user-1',
              category: 'overdue_task',
              title: 'Công việc quá hạn: Uống thuốc',
              body: `Đã quá hạn từ ngày ${YESTERDAY}.`,
              related_entity_id: 'occ-1',
              delivery_status: 'pending',
              dedupe_key: `overdue_task:occ-1:${TODAY}`,
            },
          ],
          error: null,
        },
        { data: null, error: null },
      ],
      push_subscriptions: [{ data: [PUSH_SUB_ROW], error: null }],
    });
    const err = Object.assign(new Error('Internal Server Error'), { statusCode: 500 });
    webpushSendMock.mockRejectedValue(err);

    const res = await handler();
    const body = await res.json();
    expect(body.pushSent).toBe(0);
    expect(body.pushFailed).toBe(1);
    expect(body.expiredSubscriptionsRemoved).toBe(0);
  });
});

describe('notify-scheduled handler — cursor pagination (Phase 4 tech debt)', () => {
  const ORIGINAL_BATCH_LIMIT_ENV = process.env.NOTIFY_USER_BATCH_LIMIT;

  afterEach(() => {
    if (ORIGINAL_BATCH_LIMIT_ENV === undefined) delete process.env.NOTIFY_USER_BATCH_LIMIT;
    else process.env.NOTIFY_USER_BATCH_LIMIT = ORIGINAL_BATCH_LIMIT_ENV;
  });

  it('resumes from the saved cursor via .gt(user_id, cursor)', async () => {
    dbMock = makeDb({
      scheduler_state: [{ data: { value: { lastUserId: 'user-1' } }, error: null }, { data: null, error: null }],
      user_preferences: [{ data: [prefRow({ user_id: 'user-2' })], error: null }],
      tasks: [{ data: [], error: null }],
      task_occurrences: [{ data: [], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
    });

    const res = await handler();
    expect(res.status).toBe(200);

    const prefsChain = dbMock.chainsByTable['user_preferences'][0];
    expect(prefsChain.order).toHaveBeenCalledWith('user_id', { ascending: true });
    expect(prefsChain.gt).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('does not call .gt() when there is no saved cursor yet', async () => {
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow()], error: null }],
      tasks: [{ data: [], error: null }],
      task_occurrences: [{ data: [], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
    });

    await handler();
    const prefsChain = dbMock.chainsByTable['user_preferences'][0];
    expect(prefsChain.gt).not.toHaveBeenCalled();
  });

  it('wraps back to the start (saves a null cursor) once a batch comes back short of the limit', async () => {
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow({ user_id: 'user-2' })], error: null }], // 1 row, limit is 200
      tasks: [{ data: [], error: null }],
      task_occurrences: [{ data: [], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
    });

    await handler();
    const schedulerChain = dbMock.chainsByTable['scheduler_state'][1]; // [0] = the read, [1] = the write
    expect(schedulerChain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'notify_scheduled_last_user_id', value: { lastUserId: null } }),
      { onConflict: 'key' },
    );
  });

  it('saves the last processed user_id as the new cursor when a batch comes back full', async () => {
    process.env.NOTIFY_USER_BATCH_LIMIT = '1'; // so this single fixture row already counts as "a full batch"
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow({ user_id: 'user-2' })], error: null }],
      tasks: [{ data: [], error: null }],
      task_occurrences: [{ data: [], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
    });

    await handler();
    const schedulerChain = dbMock.chainsByTable['scheduler_state'][1];
    expect(schedulerChain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'notify_scheduled_last_user_id', value: { lastUserId: 'user-2' } }),
      { onConflict: 'key' },
    );
  });
});

describe('notify-scheduled handler — resilience across users', () => {
  it('records a per-user query error without failing the whole run', async () => {
    dbMock = makeDb({
      user_preferences: [{ data: [prefRow()], error: null }],
      tasks: [{ data: null, error: { message: 'boom: tasks unavailable' } }],
      task_occurrences: [{ data: [], error: null }],
      goals: [{ data: [], error: null }],
      wake_up_logs: [{ data: null, error: null }],
    });

    const res = await handler();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.notificationsCreated).toBe(0);
    expect(body.errors.length).toBe(1);
    expect(body.errors[0]).toMatch(/boom: tasks unavailable/);
  });
});
