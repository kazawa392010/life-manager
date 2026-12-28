import { describe, expect, it } from 'vitest';
import { occRowToDomain, taskRowToDomain } from '../src/lib/dataClient/supabase';

function baseRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'task-1',
    user_id: 'user-1',
    title: 'Dậy sớm',
    description: '',
    category: '',
    priority: 'urgent',
    kind: 'daily',
    scheduled_date: null,
    start_time: '03:40',
    end_time: null,
    estimated_duration_minutes: null,
    due_date: null,
    recurrence: {},
    notification: { enabled: false },
    requires_evidence: false,
    is_archived: false,
    created_at: '2026-12-27T00:00:00.000Z',
    updated_at: '2026-12-27T00:00:00.000Z',
    ...overrides,
  };
}

describe('taskRowToDomain compatibility', () => {
  it('recovers the repeat kind from the canonical column when legacy JSON is empty', () => {
    const task = taskRowToDomain(baseRow());
    expect(task.kind).toBe('daily');
    expect(task.recurrence.kind).toBe('daily');
  });

  it('keeps daily report deadlines and recurrence details from JSON', () => {
    const task = taskRowToDomain(baseRow({
      recurrence: {
        kind: 'daily',
        dailyDueTime: '03:50',
        daysOfWeek: [1, 3, 5],
      },
    }));
    expect(task.recurrence).toMatchObject({
      kind: 'daily',
      dailyDueTime: '03:50',
      daysOfWeek: [1, 3, 5],
    });
  });

  it('uses the canonical task kind if old JSON stores a different kind', () => {
    const task = taskRowToDomain(baseRow({
      kind: 'weekly',
      recurrence: { kind: 'one_off', dailyDueTime: '03:50' },
    }));
    expect(task.kind).toBe('weekly');
    expect(task.recurrence.kind).toBe('weekly');
    expect(task.recurrence.dailyDueTime).toBe('03:50');
  });
});


describe('occRowToDomain report deadline snapshot', () => {
  it('maps the immutable database cutoff to the occurrence model', () => {
    const occurrence = occRowToDomain({
      id: 'occ-1', task_id: 'task-1', user_id: 'user-1',
      occurrence_date: '2026-12-28', source_occurrence_date: '2026-12-27', report_deadline: '21:30:00',
      status: 'postponed', priority: 'medium',
      scheduled_start: null, scheduled_end: null, actual_start: null, actual_end: null,
      note: '', evidence_required: false,
      created_at: '2026-12-27T00:00:00.000Z', updated_at: '2026-12-27T00:00:00.000Z',
    });
    expect(occurrence.sourceOccurrenceDate).toBe('2026-12-27');
    expect(occurrence.reportDeadline).toBe('21:30');
  });

  it('keeps a null cutoff when the task has no same-day reporting time', () => {
    const occurrence = occRowToDomain({
      id: 'occ-1', task_id: 'task-1', user_id: 'user-1',
      occurrence_date: '2026-12-27', report_deadline: null,
      status: 'pending', priority: 'medium',
      scheduled_start: null, scheduled_end: null, actual_start: null, actual_end: null,
      note: '', evidence_required: false,
      created_at: '2026-12-27T00:00:00.000Z', updated_at: '2026-12-27T00:00:00.000Z',
    });
    expect(occurrence.reportDeadline).toBeNull();
  });
});
