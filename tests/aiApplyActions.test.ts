import { describe, expect, it } from 'vitest';
import {
  buildGoalCreateInput,
  buildGoalPatchFromPayload,
  buildTaskCreateInput,
  buildTaskPatchFromPayload,
} from '../src/lib/ai/applyActions';

const TZ = 'Asia/Ho_Chi_Minh';

describe('buildTaskCreateInput', () => {
  it('builds a plain one_off task with sensible defaults', () => {
    const input = buildTaskCreateInput({ title: 'Đọc sách' }, 'u1', TZ);
    expect(input.userId).toBe('u1');
    expect(input.title).toBe('Đọc sách');
    expect(input.kind).toBe('one_off');
    expect(input.priority).toBe('medium');
    expect(input.scheduledDate).toBeTruthy();
    expect(input.isArchived).toBe(false);
  });

  it('falls back to a placeholder title rather than an empty one', () => {
    const input = buildTaskCreateInput({}, 'u1', TZ);
    expect(input.title.length).toBeGreaterThan(0);
  });

  it('falls back to one_off when weekly is requested without daysOfWeek', () => {
    const input = buildTaskCreateInput({ title: 'Tập gym', kind: 'weekly' }, 'u1', TZ);
    expect(input.kind).toBe('one_off');
    expect(input.scheduledDate).toBeTruthy();
  });

  it('persists the per-day report deadline for a recurring task', () => {
    const input = buildTaskCreateInput({ title: 'Đọc sách', kind: 'daily', dailyDueTime: '21:30' }, 'u1', TZ);
    expect(input.kind).toBe('daily');
    expect(input.recurrence.dailyDueTime).toBe('21:30');
  });

  it('keeps weekly when daysOfWeek is provided', () => {
    const input = buildTaskCreateInput({ title: 'Tập gym', kind: 'weekly', daysOfWeek: [1, 3, 5] }, 'u1', TZ);
    expect(input.kind).toBe('weekly');
    expect(input.recurrence.daysOfWeek).toEqual([1, 3, 5]);
    expect(input.scheduledDate).toBeUndefined();
  });

  it('falls back to one_off when date_range is requested without a range', () => {
    const input = buildTaskCreateInput({ title: 'Dự án', kind: 'date_range' }, 'u1', TZ);
    expect(input.kind).toBe('one_off');
  });

  it('keeps date_range when both bounds are provided', () => {
    const input = buildTaskCreateInput(
      { title: 'Dự án', kind: 'date_range', rangeStart: '2026-12-20', rangeEnd: '2026-12-25' },
      'u1',
      TZ,
    );
    expect(input.kind).toBe('date_range');
    expect(input.recurrence.rangeStart).toBe('2026-12-20');
    expect(input.recurrence.rangeEnd).toBe('2026-12-25');
  });
});

describe('buildTaskPatchFromPayload', () => {
  it('only includes fields actually present in the payload', () => {
    const patch = buildTaskPatchFromPayload({ title: 'Tên mới' });
    expect(patch).toEqual({ title: 'Tên mới' });
  });

  it('returns an empty patch for an empty payload', () => {
    expect(buildTaskPatchFromPayload({})).toEqual({});
  });
});

describe('buildGoalCreateInput / buildGoalPatchFromPayload', () => {
  it('builds a goal with defaults', () => {
    const input = buildGoalCreateInput({ title: 'Học tiếng Anh' }, 'u1');
    expect(input.userId).toBe('u1');
    expect(input.status).toBe('active');
    expect(input.timeframe).toBe('medium');
    expect(input.remindDaily).toBe(false);
  });

  it('patch only includes provided fields', () => {
    expect(buildGoalPatchFromPayload({ status: 'completed' })).toEqual({ status: 'completed' });
  });
});

