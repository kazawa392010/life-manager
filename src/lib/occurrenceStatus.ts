import type { ISODate, TaskOccurrence, TaskOccurrenceStatus } from '../types';
import { compareISODate } from './dates';

/**
 * "Quá hạn" is never written to storage by itself — the spec is explicit
 * that an unconfirmed task must not be silently marked failed or done. This
 * derives a display-only status so the UI can show "Quá hạn" for a pending
 * occurrence whose date has passed, without ever persisting that label.
 */
export function effectiveStatus(
  occ: TaskOccurrence,
  todayISO: ISODate,
  dailyDueTime?: string,
  nowHHMM?: string,
): TaskOccurrenceStatus {
  if (occ.status === 'pending' && compareISODate(occ.occurrenceDate, todayISO) < 0) {
    return 'overdue';
  }
  if (
    (occ.status === 'pending' || occ.status === 'in_progress') &&
    occ.occurrenceDate === todayISO &&
    dailyDueTime &&
    nowHHMM &&
    nowHHMM >= dailyDueTime
  ) {
    return 'overdue';
  }
  return occ.status;
}

export const STATUS_LABEL_VI: Record<TaskOccurrenceStatus, string> = {
  pending: 'Chưa thực hiện',
  in_progress: 'Đang thực hiện',
  completed: 'Đã hoàn thành',
  skipped: 'Bỏ qua',
  postponed: 'Đã hoãn',
  overdue: 'Quá hạn',
};

export const PRIORITY_LABEL_VI: Record<string, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};
