import type { ISODate, TaskOccurrence, TaskOccurrenceStatus } from '../types';
import { compareISODate } from './dates';

/**
 * "Quá hạn" is never written to storage by itself — the spec is explicit
 * that an unconfirmed task must not be silently marked failed or done. This
 * derives a display-only status so the UI can show "Quá hạn" for a pending
 * occurrence whose date has passed, without ever persisting that label.
 */
export function isReportDeadlineClosed(
  occurrenceDate: ISODate,
  todayISO: ISODate,
  dailyDueTime?: string,
  nowHHMM?: string,
): boolean {
  const dateComparison = compareISODate(occurrenceDate, todayISO);
  if (dateComparison < 0) return true;
  if (dateComparison > 0 || !dailyDueTime || !nowHHMM) return false;
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dailyDueTime)) return false;
  return nowHHMM >= dailyDueTime;
}

export function reportDeadlineMessage(dailyDueTime?: string): string {
  return dailyDueTime
    ? `Đã hết hạn báo cáo. Thời hạn báo cáo là ${dailyDueTime}; hệ thống không nhận kết quả sau thời điểm này.`
    : 'Đã hết hạn báo cáo cho ngày thực hiện này. Hệ thống không nhận kết quả sau khi ngày kết thúc.';
}

export function effectiveStatus(
  occ: TaskOccurrence,
  todayISO: ISODate,
  dailyDueTime?: string,
  nowHHMM?: string,
): TaskOccurrenceStatus {
  const openForReporting = ['pending', 'in_progress', 'postponed'].includes(occ.status);
  const reportDeadline = occ.reportDeadline !== undefined ? occ.reportDeadline ?? undefined : dailyDueTime;
  if (openForReporting && isReportDeadlineClosed(occ.occurrenceDate, todayISO, reportDeadline, nowHHMM)) {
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
