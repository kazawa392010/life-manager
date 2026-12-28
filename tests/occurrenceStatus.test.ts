import { describe, expect, it } from 'vitest';
import { effectiveStatus, isReportDeadlineClosed } from '../src/lib/occurrenceStatus';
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

describe('report deadline', () => {
  it('allows reporting before the configured time', () => {
    expect(isReportDeadlineClosed('2026-12-27', '2026-12-27', '21:30', '21:29')).toBe(false);
    expect(effectiveStatus(occurrence(), '2026-12-27', '21:30', '21:29')).toBe('pending');
  });

  it('closes reporting exactly at and after the configured time', () => {
    expect(isReportDeadlineClosed('2026-12-27', '2026-12-27', '21:30', '21:30')).toBe(true);
    expect(isReportDeadlineClosed('2026-12-27', '2026-12-27', '21:30', '21:31')).toBe(true);
    expect(effectiveStatus(occurrence(), '2026-12-27', '21:30', '21:30')).toBe('overdue');
  });

  it('does not close a future occurrence early', () => {
    expect(isReportDeadlineClosed('2026-12-28', '2026-12-27', '21:30', '22:00')).toBe(false);
  });

  it('closes previous-day reports even without a custom time', () => {
    expect(isReportDeadlineClosed('2026-12-26', '2026-12-27')).toBe(true);
    expect(effectiveStatus(occurrence({ occurrenceDate: '2026-12-26' }), '2026-12-27')).toBe('overdue');
  });

  it('marks previous-day work in progress overdue too', () => {
    expect(effectiveStatus(
      occurrence({ occurrenceDate: '2026-12-26', status: 'in_progress' }),
      '2026-12-27',
    )).toBe('overdue');
  });

  it('marks a rescheduled postponed occurrence overdue after its new date cutoff', () => {
    expect(effectiveStatus(
      occurrence({ status: 'postponed', occurrenceDate: '2026-12-27', reportDeadline: '21:30' }),
      '2026-12-27', '23:00', '21:30',
    )).toBe('overdue');
    expect(effectiveStatus(
      occurrence({ status: 'postponed', occurrenceDate: '2026-12-27', reportDeadline: '21:30' }),
      '2026-12-27', '23:00', '21:29',
    )).toBe('postponed');
  });

  it('uses the saved occurrence cutoff instead of a later template change', () => {
    expect(effectiveStatus(
      occurrence({ reportDeadline: '21:30' }),
      '2026-12-27', '23:59', '21:30',
    )).toBe('overdue');
  });

  it('does not mark completed or skipped work overdue', () => {
    expect(effectiveStatus({ ...occurrence({ status: 'completed' }), reportDeadline: '21:30' }, '2026-12-27', '21:30', '22:00')).toBe('completed');
    expect(effectiveStatus({ ...occurrence({ status: 'skipped' }), reportDeadline: '21:30' }, '2026-12-27', '21:30', '22:00')).toBe('skipped');
  });
});
