import { useMemo, useState } from 'react';
import { CalendarCheck, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTaskBoard, type OccurrenceWithTask } from '../features/tasks/useTaskBoard';
import { OccurrenceCard } from '../features/tasks/OccurrenceCard';
import { TaskFormModal } from '../features/tasks/TaskFormModal';
import { CompletionModal } from '../features/tasks/CompletionModal';
import { MonthCalendar } from '../features/tasks/MonthCalendar';
import { addDaysISO, DEFAULT_TIMEZONE, timeHHMMInTimezone, todayISODate, weekRangeISO } from '../lib/dates';
import { effectiveStatus } from '../lib/occurrenceStatus';
import type { Task } from '../types';

const TABS = ['today', 'tomorrow', 'week', 'month', 'unfinished', 'history'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = {
  today: 'Hôm nay',
  tomorrow: 'Ngày mai',
  week: 'Tuần này',
  month: 'Lịch tháng',
  unfinished: 'Chưa hoàn thành',
  history: 'Lịch sử',
};

export default function TasksPage() {
  const { preferences } = useApp();
  const board = useTaskBoard();
  const { occurrencesWithTask, loading, error, refresh, createTask, updateTask, deleteTask, duplicateTask, rescheduleOccurrence } = board;
  const [tab, setTab] = useState<Tab>('today');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Task | undefined>();
  const [completing, setCompleting] = useState<OccurrenceWithTask | null>(null);
  const [selectedMonthDay, setSelectedMonthDay] = useState<string | null>(null);

  const tz = preferences?.timezone ?? DEFAULT_TIMEZONE;
  const today = todayISODate(tz);
  const nowHHMM = timeHHMMInTimezone(new Date(), tz);
  const tomorrow = addDaysISO(today, 1);
  const [weekStart, weekEnd] = weekRangeISO(today, tz);

  const todayOccs = occurrencesWithTask.filter((o) => o.occurrenceDate === today);
  const tomorrowOccs = occurrencesWithTask.filter((o) => o.occurrenceDate === tomorrow);
  const weekOccs = occurrencesWithTask.filter((o) => o.occurrenceDate >= weekStart && o.occurrenceDate <= weekEnd);
  const unfinishedOccs = occurrencesWithTask.filter((o) => {
    const s = effectiveStatus(o, today, o.task.recurrence.dailyDueTime, nowHHMM);
    return s === 'pending' || s === 'in_progress' || s === 'overdue' || s === 'postponed';
  });
  const historyOccs = useMemo(
    () =>
      occurrencesWithTask
        .filter((o) => o.status === 'completed' || o.status === 'skipped' || o.status === 'postponed')
        .sort((a, b) => (a.occurrenceDate < b.occurrenceDate ? 1 : -1)),
    [occurrencesWithTask],
  );
  const monthDayOccs = selectedMonthDay
    ? occurrencesWithTask.filter((o) => o.occurrenceDate === selectedMonthDay)
    : [];

  function renderList(list: OccurrenceWithTask[], emptyText: string, showDate = false) {
    if (loading && list.length === 0) return <p className="text-sm text-muted">Đang tải...</p>;
    if (list.length === 0)
      return (
        <div className="empty-state">
          <span className="empty-state-icon">
            <CalendarCheck className="h-6 w-6" />
          </span>
          <p className="text-sm text-muted">{emptyText}</p>
        </div>
      );
    return (
      <div className="space-y-2">
        {list.map((o) => (
          <OccurrenceCard
            key={o.id}
            occurrence={o}
            showDate={showDate}
            onComplete={() => setCompleting(o)}
            onEditTask={() => { setEditing(o.task); setShowForm(true); }}
            onDeleteTask={() => deleteTask(o.task.id)}
            onDuplicateTask={() => duplicateTask(o.task.id)}
            onReschedule={(d) => rescheduleOccurrence(o.id, d)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="page-title">Công việc</h1>
        <button className="btn-primary w-full sm:w-auto" onClick={() => { setEditing(undefined); setShowForm(true); }}>
          <Plus className="h-4 w-4" /> Thêm công việc
        </button>
      </header>

      <div className="tab-bar">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`tab-btn ${tab === t ? 'tab-btn-active' : ''}`}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {tab === 'today' && renderList(todayOccs, 'Chưa có công việc nào hôm nay.')}
      {tab === 'tomorrow' && renderList(tomorrowOccs, 'Chưa có công việc nào vào ngày mai.')}
      {tab === 'week' && renderList(weekOccs, 'Chưa có công việc nào trong tuần này.', true)}
      {tab === 'unfinished' && renderList(unfinishedOccs, 'Không còn công việc nào chưa hoàn thành 🎉', true)}
      {tab === 'history' && renderList(historyOccs, 'Chưa có lịch sử hoàn thành.', true)}

      {tab === 'month' && (
        <div className="space-y-3">
          <MonthCalendar
            occurrences={occurrencesWithTask}
            selected={selectedMonthDay}
            onSelectDay={setSelectedMonthDay}
            tz={tz}
          />
          {selectedMonthDay && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-muted">Công việc ngày {selectedMonthDay}</h3>
              {renderList(monthDayOccs, 'Không có công việc nào vào ngày này.')}
            </div>
          )}
        </div>
      )}

      {showForm && (
        <TaskFormModal
          initial={editing}
          onClose={() => setShowForm(false)}
          onSubmit={async (input) => {
            if (editing) await updateTask(editing.id, input);
            else await createTask(input);
          }}
        />
      )}
      {completing && <CompletionModal occurrence={completing} onClose={() => setCompleting(null)} onSaved={refresh} />}
    </div>
  );
}
