// ===========================================================================
// Timezone-aware date helpers. No external date library — the app is meant
// to stay light and dependency-free (per spec). Everything here uses the
// Intl API, which is reliable across all evergreen browsers and Node.
// ===========================================================================

import type { ISODate } from '../types';

export const DEFAULT_TIMEZONE =
  Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';

/** Returns YYYY-MM-DD for `date` as observed in IANA timezone `tz`. */
export function toISODateInTimezone(date: Date, tz: string): ISODate {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  // en-CA formats as YYYY-MM-DD
  return fmt.format(date);
}

/** Today's date (YYYY-MM-DD) in the given timezone. */
export function todayISODate(tz: string = DEFAULT_TIMEZONE): ISODate {
  return toISODateInTimezone(new Date(), tz);
}

/** 0 (Sun) .. 6 (Sat) for `dateISO` as observed in `tz`. */
export function weekdayInTimezone(dateISO: ISODate, tz: string): number {
  // Construct a UTC instant at local noon of that date to avoid DST edge
  // cases, then read the weekday back out in the target timezone.
  const [y, m, d] = dateISO.split('-').map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' });
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[fmt.format(utcNoon)] ?? utcNoon.getUTCDay();
}

export function addDaysISO(dateISO: ISODate, days: number): ISODate {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function compareISODate(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isBeforeISODate(a: ISODate, b: ISODate): boolean {
  return compareISODate(a, b) < 0;
}

/** Monday-start week containing `dateISO`. Returns [mondayISO, sundayISO]. */
export function weekRangeISO(dateISO: ISODate, tz: string = DEFAULT_TIMEZONE): [ISODate, ISODate] {
  const weekday = weekdayInTimezone(dateISO, tz); // 0=Sun..6=Sat
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  const monday = addDaysISO(dateISO, offsetToMonday);
  const sunday = addDaysISO(monday, 6);
  return [monday, sunday];
}

export function monthRangeISO(dateISO: ISODate): [ISODate, ISODate] {
  const [y, m] = dateISO.split('-').map(Number);
  const first = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return [first, last];
}

export function nowISO(): string {
  return new Date().toISOString();
}

/** "HH:mm" for `date` as observed in IANA timezone `tz` — used to compare
 * against the "HH:mm" settings the user picks (daily review time, wake-up
 * time, quiet hours) without ever doing that comparison in UTC. */
export function timeHHMMInTimezone(date: Date, tz: string): string {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return fmt.format(date);
}

/** Minutes from "HH:mm" `a` to "HH:mm" `b` on the same day (can be negative). */
export function minutesBetweenHHMM(a: string, b: string): number {
  const [ah, am] = a.split(':').map(Number);
  const [bh, bm] = b.split(':').map(Number);
  return bh * 60 + bm - (ah * 60 + am);
}

/** The reverse of `toISODateInTimezone` + `timeHHMMInTimezone`: given a wall
 * clock date + "HH:mm" as observed in IANA timezone `tz`, returns the
 * absolute instant (ISO UTC) it corresponds to. Used to turn a user's
 * "wake-up at 06:30" setting into the concrete `WakeUpLog.expectedTime`
 * timestamp for a given day (src/features/wakeup/useWakeUp.ts).
 *
 * Two-pass trick (no timezone library, matches the Intl-only approach used
 * throughout this file): guess the instant by treating the wall-clock time
 * as if it were UTC, read back what wall-clock time that guess shows in
 * `tz`, then shift the guess by however far off it was. This converges in
 * one correction for every real-world IANA zone (the only zones where it
 * could take two are historical ones with sub-minute offsets). */
export function combineDateTimeInTimezone(dateISO: ISODate, hhmm: string, tz: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mi, 0);

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const shownHour = get('hour') % 24; // Intl can report "24" for midnight
  const shown = Date.UTC(get('year'), get('month') - 1, get('day'), shownHour, get('minute'), get('second'));
  const corrected = guess + (guess - shown);
  return new Date(corrected).toISOString();
}

/** Human-friendly label in Vietnamese, timezone-aware. */
export function formatHumanDate(dateISO: ISODate, tz: string = DEFAULT_TIMEZONE): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: tz,
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dt);
}

export function formatHumanDateTime(iso: string, tz: string = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: tz,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function daysBetweenISO(a: ISODate, b: ISODate): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const da = Date.UTC(ay, am - 1, ad);
  const db = Date.UTC(by, bm - 1, bd);
  return Math.round((db - da) / 86400000);
}

export function enumerateDatesISO(startISO: ISODate, endISO: ISODate): ISODate[] {
  const out: ISODate[] = [];
  let cur = startISO;
  let guard = 0;
  while (compareISODate(cur, endISO) <= 0 && guard < 3660) {
    out.push(cur);
    cur = addDaysISO(cur, 1);
    guard += 1;
  }
  return out;
}
