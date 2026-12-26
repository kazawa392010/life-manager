// ===========================================================================
// Recurrence engine.
//
// A Task is a TEMPLATE. It never represents a single day of work by itself.
// This module answers one pure question — "does this template apply on this
// calendar date?" — and a second one — "which dates in [start, end] does it
// apply to?". Nothing here touches storage, so it's fully unit-testable.
//
// The caller (data client) is responsible for turning "applies on date X"
// into an actual TaskOccurrence row ONLY IF one doesn't already exist for
// (taskId, occurrenceDate). That uniqueness check is what prevents duplicate
// records for recurring tasks — see dataClient/local.ts `ensureOccurrences`.
// ===========================================================================

import type { ISODate, Task } from '../types';
import { addDaysISO, compareISODate, enumerateDatesISO, weekdayInTimezone } from './dates';

export function matchesDate(task: Task, dateISO: ISODate, tz: string): boolean {
  if (task.isArchived) return false;

  switch (task.kind) {
    case 'one_off':
      return task.scheduledDate === dateISO;

    case 'daily': {
      if (!withinRecurrenceWindow(task, dateISO)) return false;
      return true;
    }

    case 'weekly': {
      if (!withinRecurrenceWindow(task, dateISO)) return false;
      const days = task.recurrence.daysOfWeek ?? [];
      if (days.length === 0) return false;
      return days.includes(weekdayInTimezone(dateISO, tz));
    }

    case 'custom_days': {
      if (!withinRecurrenceWindow(task, dateISO)) return false;
      const days = task.recurrence.daysOfWeek ?? [];
      return days.includes(weekdayInTimezone(dateISO, tz));
    }

    case 'date_range': {
      const { rangeStart, rangeEnd } = task.recurrence;
      if (!rangeStart || !rangeEnd) return false;
      return compareISODate(dateISO, rangeStart) >= 0 && compareISODate(dateISO, rangeEnd) <= 0;
    }

    default:
      return false;
  }
}

function withinRecurrenceWindow(task: Task, dateISO: ISODate): boolean {
  // A recurring task "starts" being active from its creation date onward,
  // using createdAt's date component as the floor, and stops at
  // recurrenceEndDate if the user set one.
  const createdDate = task.createdAt.slice(0, 10);
  if (compareISODate(dateISO, createdDate) < 0) return false;
  const end = task.recurrence.recurrenceEndDate;
  if (end && compareISODate(dateISO, end) > 0) return false;
  return true;
}

/**
 * All dates in [startISO, endISO] (inclusive) that `task` applies to.
 * Range is capped defensively to avoid runaway loops on bad input.
 */
export function datesForTask(
  task: Task,
  startISO: ISODate,
  endISO: ISODate,
  tz: string,
): ISODate[] {
  if (compareISODate(startISO, endISO) > 0) return [];
  return enumerateDatesISO(startISO, endISO).filter((d) => matchesDate(task, d, tz));
}

/** Convenience: dates for a rolling window of `days` starting today. */
export function datesForTaskFromToday(
  task: Task,
  todayISO: ISODate,
  days: number,
  tz: string,
): ISODate[] {
  const end = addDaysISO(todayISO, Math.max(0, days - 1));
  return datesForTask(task, todayISO, end, tz);
}
