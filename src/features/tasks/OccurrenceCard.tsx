import { useState } from 'react';
import { Camera, Check, Clock, MoreVertical, Pencil, Trash2, Copy, CalendarClock } from 'lucide-react';
import { StatusBadge, PriorityBadge } from '../../components/ui/Badge';
import { effectiveStatus, STATUS_LABEL_VI, PRIORITY_LABEL_VI } from '../../lib/occurrenceStatus';
import { todayISODate, formatHumanDate, timeHHMMInTimezone, DEFAULT_TIMEZONE } from '../../lib/dates';
import { useApp } from '../../context/AppContext';
import type { OccurrenceWithTask } from './useTaskBoard';

export function OccurrenceCard({
  occurrence,
  onComplete,
  onEditTask,
  onDeleteTask,
  onDuplicateTask,
  onReschedule,
  showDate,
}: {
  occurrence: OccurrenceWithTask;
  onComplete: () => void;
  onEditTask: () => void;
  onDeleteTask: () => void;
  onDuplicateTask: () => void;
  onReschedule: (newDateISO: string) => void;
  showDate?: boolean;
}) {
  const { preferences } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const timezone = preferences?.timezone ?? DEFAULT_TIMEZONE;
  const today = todayISODate(timezone);
  const status = effectiveStatus(occurrence, today, occurrence.task.recurrence.dailyDueTime, timeHHMMInTimezone(new Date(), timezone));
  const reportDeadline = occurrence.reportDeadline !== undefined
    ? occurrence.reportDeadline
    : occurrence.task.recurrence.dailyDueTime;
  const isDone = status === 'completed' || status === 'skipped' || status === 'overdue';

  return (
    <div className="card flex items-start gap-3.5 p-4 transition-shadow hover:shadow-card-lg">
      <button
        onClick={onComplete}
        disabled={isDone}
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
          status === 'completed'
            ? 'border-success bg-success text-white shadow-[0_0_0_4px_rgb(var(--color-success)/0.15)]'
            : 'border-border hover:border-accent hover:shadow-[0_0_0_4px_rgb(var(--color-accent)/0.15)]'
        }`}
        aria-label={status === 'overdue' ? 'Đã hết hạn báo cáo' : 'Đánh dấu hoàn thành'}
        title={status === 'overdue' ? 'Đã hết hạn báo cáo' : 'Đánh dấu hoàn thành'}
      >
        {status === 'completed' && <Check className="h-4 w-4" />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className={`font-semibold tracking-tight ${isDone ? 'text-muted line-through' : 'text-text'}`}>{occurrence.task.title}</p>
          <div className="relative shrink-0">
            <button className="btn-ghost !p-1" onClick={() => setMenuOpen((v) => !v)} aria-label="Tùy chọn">
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div
                className="card absolute right-0 z-10 mt-1 w-44 p-1 text-sm"
                onMouseLeave={() => setMenuOpen(false)}
              >
                <MenuItem icon={Pencil} label="Sửa công việc" onClick={onEditTask} />
                <MenuItem icon={Copy} label="Sao chép" onClick={onDuplicateTask} />
                <MenuItem
                  icon={CalendarClock}
                  label="Dời sang mai"
                  onClick={() => onReschedule(nextDay(occurrence.occurrenceDate))}
                />
                <MenuItem icon={Trash2} label="Xóa công việc" danger onClick={onDeleteTask} />
              </div>
            )}
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <StatusBadge status={status} label={STATUS_LABEL_VI[status]} />
          <PriorityBadge priority={occurrence.priority} label={PRIORITY_LABEL_VI[occurrence.priority]} />
          {occurrence.task.category && <span className="badge bg-surface2">{occurrence.task.category}</span>}
          {occurrence.task.startTime && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> {occurrence.task.startTime}
              {occurrence.task.endTime ? `–${occurrence.task.endTime}` : ''}
            </span>
          )}
          {reportDeadline && (
            <span className="inline-flex items-center gap-1 text-warning">
              <Clock className="h-3 w-3" /> Hạn báo cáo {reportDeadline}
            </span>
          )}
          {occurrence.evidenceRequired && (
            <span className="inline-flex items-center gap-1">
              <Camera className="h-3 w-3" /> Cần ảnh
            </span>
          )}
          {showDate && <span>{formatHumanDate(occurrence.occurrenceDate, preferences?.timezone)}</span>}
        </div>
      </div>
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface2 ${
        danger ? 'text-danger' : ''
      }`}
      onClick={onClick}
    >
      <Icon className="h-3.5 w-3.5" /> {label}
    </button>
  );
}

function nextDay(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}
