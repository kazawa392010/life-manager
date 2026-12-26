import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDaysISO, monthRangeISO, todayISODate, weekdayInTimezone } from '../../lib/dates';
import type { OccurrenceWithTask } from './useTaskBoard';

export function MonthCalendar({
  occurrences,
  selected,
  onSelectDay,
  tz,
}: {
  occurrences: OccurrenceWithTask[];
  selected: string | null;
  onSelectDay: (dateISO: string) => void;
  tz?: string;
}) {
  const today = todayISODate(tz);
  const [cursor, setCursor] = useState(today); // any date within the shown month

  const [monthStart, monthEnd] = monthRangeISO(cursor);
  const leadingBlank = weekdayInTimezone(monthStart, tz ?? 'UTC');
  const [y, m] = monthStart.split('-').map(Number);
  const daysInMonth = Number(monthEnd.split('-')[2]);

  const countByDate = new Map<string, { total: number; done: number }>();
  for (const o of occurrences) {
    const entry = countByDate.get(o.occurrenceDate) ?? { total: 0, done: 0 };
    entry.total += 1;
    if (o.status === 'completed') entry.done += 1;
    countByDate.set(o.occurrenceDate, entry);
  }

  const cells: (string | null)[] = [...Array(leadingBlank).fill(null)];
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <button className="btn-ghost !p-1.5" onClick={() => setCursor(addDaysISO(monthStart, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-medium">
          Tháng {m}/{y}
        </span>
        <button className="btn-ghost !p-1.5" onClick={() => setCursor(addDaysISO(monthEnd, 1))}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
        {cells.map((dateISO, i) => {
          if (!dateISO) return <div key={i} />;
          const info = countByDate.get(dateISO);
          const isToday = dateISO === today;
          const isSelected = dateISO === selected;
          return (
            <button
              key={dateISO}
              onClick={() => onSelectDay(dateISO)}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition-colors ${
                isSelected ? 'bg-accent text-white' : isToday ? 'bg-accent/15 text-accent' : 'hover:bg-surface2'
              }`}
            >
              {Number(dateISO.split('-')[2])}
              {info && info.total > 0 && (
                <span
                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                    info.done === info.total ? 'bg-success' : 'bg-accent2'
                  } ${isSelected ? '!bg-white' : ''}`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
