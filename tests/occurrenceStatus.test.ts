import { describe, expect, it } from 'vitest';
import { effectiveStatus } from '../src/lib/occurrenceStatus';
import type { TaskOccurrence } from '../src/types';

const occurrence = (overrides: Partial<TaskOccurrence> = {}): TaskOccurrence => ({
  id: 'o1',
  taskId: 't1',
  userId: 'u1',
  occurrenceDate: '2026-12-27',
  status: 'pending',
  priority: 'medium',
  scheduledStart: null,
  scheduledEnd: null,
  actualStart: null,
  actualEnd: null,
  note: '',
  evidenceRequired: false,
  createdAt: '2026-12-27T00:00:00.000Z',
  updatedAt: '2026-12-27T00:00:00.000Z',
  ...overrides,
});

describe('effectiveStatus', () => {
  it('keeps recurring work pending before its report time', () => {
    expect(effectiveStatus(occurrence(), '2026-12-27', '21:30', '21:29')).toBe('pending');
  });

  it('marks unfinished daily work overdue after its report time', () => {
    expect(effectiveStatus(occurrence(), '2026-12-27', '21:30', '21:30')).toBe('overdue');
    expect(effectiveStatus(occurrence({ status: 'in_progress' }), '2026-12-27', '21:30', '21:31')).toBe('overdue');
  });

  it('does not mark completed work overdue', () => {
    expect(effectiveStatus(occurrence({ status: 'completed' }), '2026-12-27', '21:30', '22:00')).toBe('completed');
  });

  it('still marks yesterday pending work overdue without a daily time', () => {
    expect(effectiveStatus(occurrence({ occurrenceDate: '2026-12-26' }), '2026-12-27')).toBe('overdue');
  });
});
