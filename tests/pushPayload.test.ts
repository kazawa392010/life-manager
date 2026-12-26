import { describe, expect, it } from 'vitest';
import { buildNotification, parsePushPayload, routeForCategory } from '../src/lib/pushPayload';

describe('parsePushPayload', () => {
  it('parses a well-formed payload', () => {
    const raw = JSON.stringify({
      title: 'Sắp đến giờ: Đọc sách',
      body: 'Dự kiến bắt đầu lúc 20:00.',
      category: 'upcoming_task',
      relatedEntityId: 'occ-1',
      notificationId: 'notif-1',
    });
    expect(parsePushPayload(raw)).toEqual({
      title: 'Sắp đến giờ: Đọc sách',
      body: 'Dự kiến bắt đầu lúc 20:00.',
      category: 'upcoming_task',
      relatedEntityId: 'occ-1',
      notificationId: 'notif-1',
    });
  });

  it('falls back to a generic notification for null/undefined/empty input', () => {
    for (const input of [null, undefined, '']) {
      const result = parsePushPayload(input);
      expect(result.title).toBe('Hành Trình');
      expect(result.category).toBe('unknown');
    }
  });

  it('falls back instead of throwing on malformed JSON', () => {
    expect(() => parsePushPayload('{not json')).not.toThrow();
    expect(parsePushPayload('{not json').category).toBe('unknown');
  });

  it('falls back to defaults for missing/wrong-typed fields without throwing', () => {
    const result = parsePushPayload(JSON.stringify({ title: 123, relatedEntityId: 42 }));
    expect(result.title).toBe('Hành Trình');
    expect(result.relatedEntityId).toBeNull();
  });
});

describe('routeForCategory', () => {
  it('maps every known category to a real route', () => {
    const cases: Record<string, string> = {
      upcoming_task: '/tasks',
      overdue_task: '/tasks',
      unconfirmed_tasks: '/tasks',
      daily_review: '/checkins',
      wake_up: '/',
      goal_reminder: '/goals',
      goal_deadline: '/goals',
      weekly_summary: '/analytics',
      ai_suggestion: '/assistant',
    };
    for (const [category, route] of Object.entries(cases)) {
      expect(routeForCategory(category)).toBe(route);
    }
  });

  it('falls back to home for an unknown category instead of throwing', () => {
    expect(routeForCategory('something_new')).toBe('/');
  });
});

describe('buildNotification', () => {
  it('builds options with a tag so repeated pushes for the same notification replace each other', () => {
    const built = buildNotification({
      title: 'Xác nhận thức dậy',
      body: 'Đã đến giờ.',
      category: 'wake_up',
      relatedEntityId: null,
      notificationId: 'n-1',
    });
    expect(built.title).toBe('Xác nhận thức dậy');
    expect(built.options.tag).toBe('n-1');
    expect(built.options.data.url).toBe('/');
  });

  it('falls back the tag to the category when there is no notificationId', () => {
    const built = buildNotification({
      title: 't',
      body: 'b',
      category: 'overdue_task',
      relatedEntityId: null,
      notificationId: null,
    });
    expect(built.options.tag).toBe('overdue_task');
  });
});
