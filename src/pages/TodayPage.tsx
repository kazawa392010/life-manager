import { useMemo, useState } from 'react';
import { Bot, Plus, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTaskBoard, type OccurrenceWithTask } from '../features/tasks/useTaskBoard';
import { OccurrenceCard } from '../features/tasks/OccurrenceCard';
import { TaskFormModal } from '../features/tasks/TaskFormModal';
import { CompletionModal } from '../features/tasks/CompletionModal';
import { ProgressBar } from '../components/ui/ProgressBar';
import { addDaysISO, DEFAULT_TIMEZONE, timeHHMMInTimezone, todayISODate, formatHumanDate } from '../lib/dates';
import { effectiveStatus } from '../lib/occurrenceStatus';
import { computeAnalytics } from '../lib/analytics';
import { detectMotivationDip, MOTIVATION_DIP_MESSAGE } from '../lib/motivationSignals';
import type { Task } from '../types';

const MOTIVATION_PROMPT =
  'Dạo này tôi cảm thấy khá mất động lực và hay trì hoãn. Hãy động viên tôi dựa trên những gì tôi đã chia sẻ về bản thân.';

export default function TodayPage() {
  const { preferences, user } = useApp();
  const { occurrencesWithTask, loading, error, refresh, createTask, updateTask, deleteTask, duplicateTask, rescheduleOccurrence } =
    useTaskBoard();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Task | undefined>();
  const [completing, setCompleting] = useState<OccurrenceWithTask | null>(null);
  const [dismissedDipReason, setDismissedDipReason] = useState<string | null>(null);
  const navigate = useNavigate();

  const timezone = preferences?.timezone ?? DEFAULT_TIMEZONE;
  const today = todayISODate(timezone);
  const nowHHMM = timeHHMMInTimezone(new Date(), timezone);
  const allTodayOccs = useMemo(
    () => occurrencesWithTask.filter((o) => o.occurrenceDate === today).sort(sortByPriorityAndTime),
    [occurrencesWithTask, today],
  );
  const overdueOccs = useMemo(
    () => occurrencesWithTask
      .filter((o) => effectiveStatus(o, today, o.task.recurrence.dailyDueTime, nowHHMM) === 'overdue')
      .sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate)),
    [occurrencesWithTask, today, nowHHMM],
  );
  const todayOccs = allTodayOccs.filter(
    (o) => effectiveStatus(o, today, o.task.recurrence.dailyDueTime, nowHHMM) !== 'overdue',
  );

  const doneCount = allTodayOccs.filter((o) => o.status === 'completed').length;

  // feature_5 — proactive motivation nudge: a free, instant heuristic over
  // already-computed analytics (no AI call here; see src/lib/motivationSignals.ts).
  // goals is passed as [] since detectMotivationDip never reads
  // goalProgressAverage, the only metric that depends on it.
  const metrics7d = useMemo(
    () => computeAnalytics(occurrencesWithTask, [], addDaysISO(today, -6), today),
    [occurrencesWithTask, today],
  );
  const motivationSignal = useMemo(() => detectMotivationDip(metrics7d), [metrics7d]);
  const showDipBanner = motivationSignal.dip && motivationSignal.reason !== dismissedDipReason;

  if (!user) return null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="page-title">Chào {user.displayName} 👋</h1>
          <p className="mt-1 text-sm text-muted">{formatHumanDate(today, preferences?.timezone)}</p>
        </div>
        <button className="btn-primary w-full sm:w-auto" onClick={() => { setEditing(undefined); setShowForm(true); }}>
          <Plus className="h-4 w-4" /> Thêm công việc
        </button>
      </header>

      {showDipBanner && motivationSignal.reason && (
        <div className="card flex items-start gap-3 border-accent2/40 bg-accent2/10 p-4">
          <Bot className="mt-0.5 h-5 w-5 shrink-0 text-accent2" />
          <div className="flex-1">
            <p className="text-sm">
              {MOTIVATION_DIP_MESSAGE[motivationSignal.reason]} Bạn có muốn trò chuyện với trợ lý AI để được động viên không?
            </p>
            <div className="mt-2 flex gap-2">
              <button
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => navigate(`/assistant?prompt=${encodeURIComponent(MOTIVATION_PROMPT)}`)}
              >
                Trò chuyện với trợ lý
              </button>
              <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setDismissedDipReason(motivationSignal.reason)}>
                Để sau
              </button>
            </div>
          </div>
        </div>
      )}

      {allTodayOccs.length > 0 && (
        <div className="card p-4">
          <div className="mb-2.5 flex items-baseline justify-between">
            <p className="text-sm font-medium text-muted">Tiến độ hôm nay</p>
            <p className="text-sm font-bold text-text">
              {doneCount}<span className="text-muted">/{allTodayOccs.length}</span>
            </p>
          </div>
          <ProgressBar percent={allTodayOccs.length ? (doneCount / allTodayOccs.length) * 100 : 0} />
        </div>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}
      {loading && todayOccs.length === 0 && <p className="text-sm text-muted">Đang tải...</p>}

      <div className={`today-sections ${overdueOccs.length > 0 ? 'has-overdue' : ''}`}>
        {overdueOccs.length > 0 && (
          <section className="min-w-0">
            <h2 className="section-label mb-2.5 text-danger">
              Quá hạn ({overdueOccs.length})
            </h2>
            <div className="space-y-2">
              {overdueOccs.slice(0, 5).map((o) => (
                <OccurrenceCard
                  key={o.id}
                  occurrence={o}
                  showDate
                  onComplete={() => setCompleting(o)}
                  onEditTask={() => { setEditing(o.task); setShowForm(true); }}
                  onDeleteTask={() => deleteTask(o.task.id)}
                  onDuplicateTask={() => duplicateTask(o.task.id)}
                  onReschedule={(d) => rescheduleOccurrence(o.id, d)}
                />
              ))}
            </div>
          </section>
        )}

        <section className="min-w-0">
          <h2 className="section-label mb-2.5 text-muted">Hôm nay</h2>
          {todayOccs.length === 0 && allTodayOccs.length === 0 && !loading ? (
            <div className="empty-state">
              <span className="empty-state-icon">
                <Sun className="h-6 w-6" />
              </span>
              <p className="text-sm text-muted">
                Chưa có công việc nào cho hôm nay. Nhấn "Thêm công việc" để bắt đầu.
              </p>
            </div>
          ) : todayOccs.length === 0 ? (
            <div className="empty-state">
              <p className="text-sm text-muted">Các hạn báo cáo hôm nay đã kết thúc. Không thể gửi kết quả muộn.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {todayOccs.map((o) => (
                <OccurrenceCard
                  key={o.id}
                  occurrence={o}
                  onComplete={() => setCompleting(o)}
                  onEditTask={() => { setEditing(o.task); setShowForm(true); }}
                  onDeleteTask={() => deleteTask(o.task.id)}
                  onDuplicateTask={() => duplicateTask(o.task.id)}
                  onReschedule={(d) => rescheduleOccurrence(o.id, d)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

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

      {completing && (
        <CompletionModal occurrence={completing} onClose={() => setCompleting(null)} onSaved={refresh} />
      )}
    </div>
  );
}

function sortByPriorityAndTime(a: OccurrenceWithTask, b: OccurrenceWithTask): number {
  const order = { urgent: 0, high: 1, medium: 2, low: 3 } as const;
  const p = order[a.priority] - order[b.priority];
  if (p !== 0) return p;
  return (a.task.startTime ?? '99:99').localeCompare(b.task.startTime ?? '99:99');
}
