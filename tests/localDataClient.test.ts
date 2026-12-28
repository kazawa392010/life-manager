import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDataClient } from '../src/lib/dataClient/local';
import { addDaysISO, todayISODate } from '../src/lib/dates';

function makeImageFile(name = 'photo.jpg'): File {
  return new File([new Uint8Array(1024)], name, { type: 'image/jpeg' });
}

// A daily task only generates occurrences from its creation date onward (see
// recurrence.ts withinRecurrenceWindow), and createTask() always stamps
// createdAt as "now". So every range used below is anchored to the real
// "today" the test suite runs on, not a fixed historical date.
const today = todayISODate();

describe('LocalDataClient.ensureAndListOccurrences', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('does not create duplicate occurrences when called twice for the same range', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    await client.createTask({
      userId: user.id,
      title: 'Uống nước',
      description: '',
      category: '',
      priority: 'medium',
      kind: 'daily',
      recurrence: { kind: 'daily' },
      notification: { enabled: false },
      requiresEvidence: false,
      isArchived: false,
    });

    const first = await client.ensureAndListOccurrences(user.id, today, addDaysISO(today, 4));
    expect(first).toHaveLength(5);

    const second = await client.ensureAndListOccurrences(user.id, today, addDaysISO(today, 4));
    expect(second).toHaveLength(5);
    expect(new Set(second.map((o) => o.id)).size).toBe(5);
    // Same occurrence IDs both times — nothing was regenerated.
    expect(new Set(first.map((o) => o.id))).toEqual(new Set(second.map((o) => o.id)));
  });

  it('does not regenerate the original date after an occurrence is postponed', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    const task = await client.createTask({
      userId: user.id,
      title: 'Công việc lặp hằng ngày',
      description: '',
      category: '',
      priority: 'medium',
      kind: 'daily',
      recurrence: { kind: 'daily' },
      notification: { enabled: false },
      requiresEvidence: false,
      isArchived: false,
    });
    const original = (await client.ensureAndListOccurrences(user.id, today, today))[0];
    expect(original.sourceOccurrenceDate).toBe(today);

    await client.rescheduleOccurrence(original.id, addDaysISO(today, 1));
    await client.ensureAndListOccurrences(user.id, today, today);
    const history = await client.listOccurrenceHistory(user.id, addDaysISO(today, 1), 20);
    const taskRows = history.filter((row) => row.taskId === task.id);

    expect(taskRows).toHaveLength(1);
    expect(taskRows[0].id).toBe(original.id);
    expect(taskRows[0].sourceOccurrenceDate).toBe(today);
    expect(taskRows[0].occurrenceDate).toBe(addDaysISO(today, 1));
  });

  it('keeps a saved reporting cutoff after the template is edited and after postponement', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-28T12:00:00.000Z')); // 19:00 in Asia/Ho_Chi_Minh
    try {
      const client = new LocalDataClient();
      const user = await client.signInOrCreateLocalProfile('Deadline Test');
      const task = await client.createTask({
        userId: user.id,
        title: 'Công việc có hạn báo cáo',
        description: '',
        category: '',
        priority: 'medium',
        kind: 'daily',
        recurrence: { kind: 'daily', dailyDueTime: '21:30' },
        notification: { enabled: false },
        requiresEvidence: false,
        isArchived: false,
      });
      const occ = (await client.ensureAndListOccurrences(user.id, '2026-12-28', '2026-12-28'))[0];
      expect(occ.reportDeadline).toBe('21:30');
      await client.updateOccurrence(occ.id, { status: 'postponed' });
      await client.updateTask(task.id, { recurrence: { kind: 'daily', dailyDueTime: '23:59' } });
      vi.setSystemTime(new Date('2026-12-28T23:00:00.000Z')); // after 21:30 in CI's UTC timezone (and after midnight in HCM)
      await expect(client.updateOccurrence(occ.id, { status: 'completed' })).rejects.toThrow('21:30');
      await expect(client.updateOccurrence(occ.id, { status: 'skipped' })).rejects.toThrow('21:30');
    } finally {
      vi.useRealTimers();
    }
  });

  it('completing one occurrence of a recurring task never changes another day\'s history', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    await client.createTask({
      userId: user.id,
      title: 'Tập thể dục',
      description: '',
      category: '',
      priority: 'medium',
      kind: 'daily',
      recurrence: { kind: 'daily' },
      notification: { enabled: false },
      requiresEvidence: false,
      isArchived: false,
    });
    const day1ISO = today;
    const day2ISO = addDaysISO(today, 1);
    const occs = await client.ensureAndListOccurrences(user.id, day1ISO, addDaysISO(today, 2));
    const day1 = occs.find((o) => o.occurrenceDate === day1ISO)!;
    const day2 = occs.find((o) => o.occurrenceDate === day2ISO)!;

    await client.updateOccurrence(day1.id, { status: 'completed' });

    const refreshed = await client.ensureAndListOccurrences(user.id, day1ISO, addDaysISO(today, 2));
    const refreshedDay1 = refreshed.find((o) => o.id === day1.id)!;
    const refreshedDay2 = refreshed.find((o) => o.id === day2.id)!;
    expect(refreshedDay1.status).toBe('completed');
    expect(refreshedDay2.status).toBe('pending');
  });
});

describe('LocalDataClient notifications (Phase 3)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('createNotificationIfAbsent is a no-op the second time for the same dedupeKey', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    const input = {
      userId: user.id,
      category: 'daily_review' as const,
      title: 'Đã đến giờ tổng kết ngày',
      body: '',
      relatedEntityId: null,
      deliveryStatus: 'pending' as const,
      dedupeKey: `daily_review:${today}`,
    };
    const first = await client.createNotificationIfAbsent(input);
    expect(first).not.toBeNull();
    const second = await client.createNotificationIfAbsent(input);
    expect(second).toBeNull();

    const list = await client.listNotifications(user.id);
    expect(list).toHaveLength(1);
    expect(list[0].isRead).toBe(false);
  });

  it('marks a single notification and all notifications as read', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    const a = await client.createNotificationIfAbsent({
      userId: user.id,
      category: 'wake_up',
      title: 'A',
      body: '',
      relatedEntityId: null,
      deliveryStatus: 'pending',
      dedupeKey: 'a',
    });
    await client.createNotificationIfAbsent({
      userId: user.id,
      category: 'wake_up',
      title: 'B',
      body: '',
      relatedEntityId: null,
      deliveryStatus: 'pending',
      dedupeKey: 'b',
    });

    await client.markNotificationRead(a!.id);
    let list = await client.listNotifications(user.id);
    expect(list.find((n) => n.id === a!.id)?.isRead).toBe(true);
    expect(list.find((n) => n.dedupeKey === 'b')?.isRead).toBe(false);

    await client.markAllNotificationsRead(user.id);
    list = await client.listNotifications(user.id);
    expect(list.every((n) => n.isRead)).toBe(true);
  });
});

describe('LocalDataClient push subscriptions (Phase 3)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves and removes a push subscription by endpoint', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    await client.savePushSubscription(user.id, {
      endpoint: 'https://push.example/abc',
      keys: { p256dh: 'p', auth: 'a' },
    });
    // Re-subscribing the same endpoint (e.g. browser refreshed the
    // subscription) must replace, never duplicate.
    await client.savePushSubscription(user.id, {
      endpoint: 'https://push.example/abc',
      keys: { p256dh: 'p2', auth: 'a2' },
    });
    await client.removePushSubscription('https://push.example/abc');
    // Nothing public to list from the client side — this just asserts
    // neither call throws, mirroring what the UI actually depends on.
  });
});

describe('LocalDataClient wake-up logs (Phase 3 / feature_6)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns null before any log exists, then upserts by (user, date)', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    expect(await client.getWakeUpLogForDate(user.id, today)).toBeNull();

    const created = await client.saveWakeUpLog({
      userId: user.id,
      logDate: today,
      expectedTime: `${today}T00:00:00.000Z`,
      confirmedAt: null,
      challengePassed: null,
      attempts: 0,
    });
    expect(await client.getWakeUpLogForDate(user.id, today)).toEqual(created);

    const confirmed = await client.saveWakeUpLog({
      userId: user.id,
      logDate: today,
      expectedTime: created.expectedTime,
      confirmedAt: `${today}T00:05:00.000Z`,
      challengePassed: true,
      attempts: 1,
    });
    expect(confirmed.id).toBe(created.id); // same row, updated in place
    expect((await client.listWakeUpLogs(user.id))).toHaveLength(1);
    expect((await client.getWakeUpLogForDate(user.id, today))?.confirmedAt).toBe(`${today}T00:05:00.000Z`);
  });
});

describe('LocalDataClient custom background (Phase 4)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uploads, reads back, and deletes a custom background', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');

    const path = await client.uploadCustomBackground(user.id, makeImageFile());
    expect(path).toBe(`background/${user.id}`);
    expect(await client.getCustomBackgroundUrl(path)).toMatch(/^blob:/);

    // Re-uploading replaces the same key rather than accumulating blobs.
    const path2 = await client.uploadCustomBackground(user.id, makeImageFile('second.jpg'));
    expect(path2).toBe(path);

    await client.deleteCustomBackground(path);
    expect(await client.getCustomBackgroundUrl(path)).toBe('');
  });

  it('rejects an oversized or unsupported file the same way evidence uploads do', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    const tooBig = new File([new Uint8Array(9 * 1024 * 1024)], 'huge.jpg', { type: 'image/jpeg' });
    await expect(client.uploadCustomBackground(user.id, tooBig)).rejects.toThrow(/quá lớn/);
  });
});

describe('LocalDataClient analytics report snapshots (Phase 4)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves snapshots and lists them newest period_end first', async () => {
    const client = new LocalDataClient();
    const user = await client.signInOrCreateLocalProfile('Test User');
    const metrics = {
      completionRate: 0.5,
      streakCurrent: 1,
      streakBest: 3,
      totalCompleted: 10,
      totalMissed: 5,
      byPriority: {},
      byWeekday: [],
    } as any;

    await client.saveAnalyticsReport({
      userId: user.id,
      periodStart: addDaysISO(today, -13),
      periodEnd: addDaysISO(today, -7),
      metrics: { ...metrics, completionRate: 0.4 },
      aiSummary: null,
    });
    await client.saveAnalyticsReport({
      userId: user.id,
      periodStart: addDaysISO(today, -6),
      periodEnd: today,
      metrics: { ...metrics, completionRate: 0.6 },
      aiSummary: 'Tuần này tốt hơn tuần trước.',
    });

    const list = await client.listAnalyticsReports(user.id);
    expect(list).toHaveLength(2);
    expect(list[0].periodEnd).toBe(today); // newest first
    expect(list[0].metrics.completionRate).toBe(0.6);
    expect(list[1].aiSummary).toBeNull();
    expect(list[0].id).not.toBe(list[1].id);
  });
});

describe('LocalDataClient export / delete personal data (Phase 4)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  async function seedSomeData(client: LocalDataClient) {
    const user = await client.signInOrCreateLocalProfile('Test User');
    const task = await client.createTask({
      userId: user.id,
      title: 'Đọc sách',
      description: '',
      category: '',
      priority: 'medium',
      kind: 'daily',
      recurrence: { kind: 'daily' },
      notification: { enabled: false },
      requiresEvidence: false,
      isArchived: false,
    });
    await client.ensureAndListOccurrences(user.id, today, today);
    const goal = await client.createGoal({
      userId: user.id,
      title: 'Học tiếng Anh',
      description: '',
      reason: '',
      timeframe: 'short',
      priority: 'medium',
      dueDate: null,
      status: 'active',
      remindDaily: false,
    });
    await client.createMilestone({ goalId: goal.id, title: 'Mốc 1', targetDate: null, isDone: false, completedAt: null, order: 0 });
    await client.addMotivationImage(user.id, makeImageFile(), 'Ảnh động lực');
    return { user, task };
  }

  it('exportUserData returns every row this user owns', async () => {
    const client = new LocalDataClient();
    const { user } = await seedSomeData(client);

    const dump = await client.exportUserData(user.id);
    expect(dump.userId).toBe(user.id);
    expect(dump.tasks).toHaveLength(1);
    expect(dump.occurrences.length).toBeGreaterThan(0);
    expect(dump.goals).toHaveLength(1);
    expect(dump.milestones).toHaveLength(1);
    expect(dump.motivationImages).toHaveLength(1);
    expect(dump.preferences.userId).toBe(user.id);
  });

  it('deleteAllUserData wipes everything but keeps the activity log and resets preferences/motivation to defaults', async () => {
    const client = new LocalDataClient();
    const { user } = await seedSomeData(client);
    await client.updatePreferences(user.id, { theme: 'forest' });
    await client.updateMotivationProfile(user.id, { ultimateDream: 'Something big' });

    await client.deleteAllUserData(user.id);

    const dump = await client.exportUserData(user.id);
    expect(dump.tasks).toHaveLength(0);
    expect(dump.occurrences).toHaveLength(0);
    expect(dump.goals).toHaveLength(0);
    expect(dump.milestones).toHaveLength(0);
    expect(dump.motivationImages).toHaveLength(0);
    expect(dump.preferences.theme).toBe('ocean'); // reset to default, not deleted
    expect(dump.motivationProfile.ultimateDream).toBe('');

    // The deletion itself is logged, so activity_logs is not empty.
    const activity = await client.listActivity(user.id, 10);
    expect(activity.some((a) => a.action === 'user_data_deleted')).toBe(true);
  });
});
