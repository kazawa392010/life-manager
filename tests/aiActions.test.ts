import { describe, expect, it } from 'vitest';
import { validateAiAction, validateAiActionList, ALLOWED_AI_ACTIONS } from '../src/lib/ai/actions';

describe('validateAiAction — structural gatekeeping', () => {
  it('rejects a non-object', () => {
    const result = validateAiAction('not an object');
    expect('rejection' in result).toBe(true);
  });

  it('rejects a type outside ALLOWED_AI_ACTIONS', () => {
    const result = validateAiAction({ type: 'delete_everything', payload: {} });
    expect('rejection' in result).toBe(true);
    if ('rejection' in result) {
      expect(result.rejection.reason).toMatch(/không nằm trong danh sách/);
    }
  });

  it('never lets an unknown action type through even if payload looks valid', () => {
    const result = validateAiAction({ type: 'wipe_db', payload: { title: 'x' } });
    expect('action' in result).toBe(false);
  });

  it('accepts every member of ALLOWED_AI_ACTIONS given a minimally valid payload', () => {
    const minimalPayloads: Record<string, Record<string, unknown>> = {
      create_task: { title: 'Đọc sách' },
      update_task: { taskId: 't1', title: 'Tên mới' },
      reschedule_task: { occurrenceId: 'o1', newDate: '2026-12-20' },
      create_goal: { title: 'Học tiếng Anh' },
      update_goal: { goalId: 'g1', title: 'Mục tiêu mới' },
      create_milestone: { goalId: 'g1', title: 'Bước 1' },
      create_schedule: { tasks: [{ title: 'Việc 1' }] },
      generate_report: { text: 'Tuần này bạn làm tốt lắm.' },
      review_productivity: { text: 'Nhận xét năng suất.' },
    };
    for (const type of ALLOWED_AI_ACTIONS) {
      const result = validateAiAction({ type, payload: minimalPayloads[type] });
      expect('action' in result, `expected ${type} to validate`).toBe(true);
    }
  });

  it('rejects update actions that contain an ID but no actual changes', () => {
    expect('rejection' in validateAiAction({ type: 'update_task', payload: { taskId: 't1' } })).toBe(true);
    expect('rejection' in validateAiAction({ type: 'update_task', payload: { taskId: 't1', title: '   ' } })).toBe(true);
    expect('rejection' in validateAiAction({ type: 'update_goal', payload: { goalId: 'g1' } })).toBe(true);
  });

  it('rejects create_task missing the required title', () => {
    const result = validateAiAction({ type: 'create_task', payload: {} });
    expect('rejection' in result).toBe(true);
  });

  it('accepts a validated daily report time on recurring task actions', () => {
    const result = validateAiAction({ type: 'create_task', payload: { title: 'Đọc sách', kind: 'daily', dailyDueTime: '21:30' } });
    expect('action' in result).toBe(true);
    if ('action' in result) expect(result.action.payload.dailyDueTime).toBe('21:30');
  });

  it('rejects malformed daily report time', () => {
    const result = validateAiAction({ type: 'create_task', payload: { title: 'Đọc sách', kind: 'daily', dailyDueTime: '25:70' } });
    expect('rejection' in result).toBe(true);
  });

  it('rejects an invalid enum value instead of silently coercing it', () => {
    const result = validateAiAction({ type: 'create_task', payload: { title: 'x', priority: 'super-urgent' } });
    expect('rejection' in result).toBe(true);
  });

  it('rejects a malformed date', () => {
    const result = validateAiAction({ type: 'reschedule_task', payload: { occurrenceId: 'o1', newDate: '20-12-2026' } });
    expect('rejection' in result).toBe(true);
  });

  it('rejects an impossible calendar date even when its format is correct', () => {
    const result = validateAiAction({
      type: 'reschedule_task',
      payload: { occurrenceId: 'o1', newDate: '2026-02-30' },
    });
    expect('rejection' in result).toBe(true);
    if ('rejection' in result) expect(result.rejection.reason).toContain('ngày hợp lệ');
  });

  it('fills in a default Vietnamese summary when the model omits it', () => {
    const result = validateAiAction({ type: 'create_task', payload: { title: 'Tập thể dục' } });
    expect('action' in result).toBe(true);
    if ('action' in result) expect(result.action.summary.length).toBeGreaterThan(0);
  });

  it('keeps a model-provided summary when present', () => {
    const result = validateAiAction({ type: 'create_task', payload: { title: 'Tập thể dục' }, summary: 'Thêm buổi tập' });
    if ('action' in result) expect(result.action.summary).toBe('Thêm buổi tập');
  });

  it('rejects create_schedule with an empty tasks array', () => {
    const result = validateAiAction({ type: 'create_schedule', payload: { tasks: [] } });
    expect('rejection' in result).toBe(true);
  });

  it('rejects create_schedule with more than 5 tasks', () => {
    const tasks = Array.from({ length: 6 }, (_, i) => ({ title: `Việc ${i}` }));
    const result = validateAiAction({ type: 'create_schedule', payload: { tasks } });
    expect('rejection' in result).toBe(true);
  });

  it('propagates a per-item error from create_schedule with the item index', () => {
    const result = validateAiAction({ type: 'create_schedule', payload: { tasks: [{ title: 'ok' }, {}] } });
    expect('rejection' in result).toBe(true);
    if ('rejection' in result) expect(result.rejection.reason).toMatch(/thứ 2/);
  });
});

describe('validateAiActionList', () => {
  it('splits a mixed list into valid actions and rejections, preserving order', () => {
    const { actions, rejections } = validateAiActionList([
      { type: 'create_task', payload: { title: 'A' } },
      { type: 'not_allowed', payload: {} },
      { type: 'create_task', payload: {} }, // missing title
      { type: 'create_goal', payload: { title: 'B' } },
    ]);
    expect(actions).toHaveLength(2);
    expect(actions[0].payload.title).toBe('A');
    expect(actions[1].payload.title).toBe('B');
    expect(rejections).toHaveLength(2);
  });

  it('limits each response to five proposed actions', () => {
    const { actions, rejections } = validateAiActionList(
      Array.from({ length: 7 }, (_, i) => ({ type: 'create_task', payload: { title: `Việc ${i}` } })),
    );
    expect(actions).toHaveLength(5);
    expect(rejections).toHaveLength(1);
    expect(rejections[0].reason).toContain('5 thao tác');
  });

  it('returns empty arrays for non-array input instead of throwing', () => {
    expect(validateAiActionList(null)).toEqual({ actions: [], rejections: [] });
    expect(validateAiActionList(undefined)).toEqual({ actions: [], rejections: [] });
    expect(validateAiActionList('oops')).toEqual({ actions: [], rejections: [] });
  });
});
