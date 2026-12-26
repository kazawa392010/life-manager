import { describe, expect, it } from 'vitest';
import { actionRequiresApproval, describeActionPayload } from '../src/features/assistant/formatAction';
import type { AiAction } from '../src/types';

function action(type: AiAction['type'], payload: Record<string, unknown>): AiAction {
  return { type, summary: 'x', payload };
}

describe('describeActionPayload', () => {
  it('describes create_task with title, category and priority', () => {
    const line = describeActionPayload(action('create_task', { title: 'Đọc sách', category: 'Học tập', priority: 'high' }));
    expect(line).toContain('Đọc sách');
    expect(line).toContain('Học tập');
    expect(line).toContain('cao');
  });

  it('describes reschedule_task with the new date', () => {
    expect(describeActionPayload(action('reschedule_task', { occurrenceId: 'o1', newDate: '2026-12-25' }))).toBe(
      'Dời sang ngày 2026-12-25',
    );
  });

  it('describes create_schedule with a task count and preview', () => {
    const line = describeActionPayload(
      action('create_schedule', { tasks: [{ title: 'A' }, { title: 'B' }] }),
    );
    expect(line).toContain('2 công việc');
    expect(line).toContain('A');
    expect(line).toContain('B');
  });

  it('never throws on an empty payload', () => {
    for (const type of ['create_task', 'update_task', 'reschedule_task', 'create_goal', 'update_goal', 'create_milestone', 'create_schedule', 'generate_report', 'review_productivity'] as const) {
      expect(() => describeActionPayload(action(type, {}))).not.toThrow();
    }
  });
});

describe('actionRequiresApproval', () => {
  it('is false only for read-only report actions', () => {
    expect(actionRequiresApproval(action('generate_report', {}))).toBe(false);
    expect(actionRequiresApproval(action('review_productivity', {}))).toBe(false);
    expect(actionRequiresApproval(action('create_task', {}))).toBe(true);
  });
});
