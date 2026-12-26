import { describe, expect, it } from 'vitest';
import {
  combineDateTimeInTimezone,
  minutesBetweenHHMM,
  timeHHMMInTimezone,
} from '../src/lib/dates';

describe('timeHHMMInTimezone', () => {
  it('reads the wall-clock time in the given IANA timezone', () => {
    // 2026-06-15T00:00:00Z is 07:00 in Asia/Ho_Chi_Minh (UTC+7, no DST).
    expect(timeHHMMInTimezone(new Date('2026-06-15T00:00:00Z'), 'Asia/Ho_Chi_Minh')).toBe('07:00');
    expect(timeHHMMInTimezone(new Date('2026-06-15T00:00:00Z'), 'UTC')).toBe('00:00');
  });
});

describe('minutesBetweenHHMM', () => {
  it('computes signed minute differences on the same day', () => {
    expect(minutesBetweenHHMM('06:30', '06:45')).toBe(15);
    expect(minutesBetweenHHMM('06:45', '06:30')).toBe(-15);
    expect(minutesBetweenHHMM('00:00', '00:00')).toBe(0);
  });
});

describe('combineDateTimeInTimezone', () => {
  it('converts a wall-clock date+time in a fixed-offset zone to the right UTC instant', () => {
    expect(combineDateTimeInTimezone('2026-06-15', '07:00', 'Asia/Ho_Chi_Minh')).toBe('2026-06-15T00:00:00.000Z');
    expect(combineDateTimeInTimezone('2026-01-01', '00:00', 'Asia/Ho_Chi_Minh')).toBe('2025-12-31T17:00:00.000Z');
  });

  it('round-trips through timeHHMMInTimezone / toISODateInTimezone', () => {
    const iso = combineDateTimeInTimezone('2026-03-10', '14:25', 'Asia/Ho_Chi_Minh');
    expect(timeHHMMInTimezone(new Date(iso), 'Asia/Ho_Chi_Minh')).toBe('14:25');
  });

  it('accounts for DST in a zone that observes it', () => {
    // America/New_York: EST (UTC-5) in January, EDT (UTC-4) in July.
    expect(combineDateTimeInTimezone('2026-01-15', '09:00', 'America/New_York')).toBe('2026-01-15T14:00:00.000Z');
    expect(combineDateTimeInTimezone('2026-07-15', '09:00', 'America/New_York')).toBe('2026-07-15T13:00:00.000Z');
  });

  it('handles the UTC zone identically to the raw ISO string', () => {
    expect(combineDateTimeInTimezone('2026-05-01', '12:00', 'UTC')).toBe('2026-05-01T12:00:00.000Z');
  });
});
