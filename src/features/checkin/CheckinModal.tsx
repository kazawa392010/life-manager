import { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { useApp } from '../../context/AppContext';
import { useTaskBoard } from '../tasks/useTaskBoard';
import { DEFAULT_TIMEZONE, timeHHMMInTimezone, todayISODate } from '../../lib/dates';
import { effectiveStatus } from '../../lib/occurrenceStatus';
import { buildCheckinSummary } from './useCheckin';
import type { CheckinTaskDecision } from '../../types';

const DECISION_LABEL: Record<CheckinTaskDecision, string> = {
  completed: 'Đã hoàn thành',
  not_completed: 'Chưa hoàn thành',
  skipped: 'Đã bỏ qua',
  postponed: 'Đã hoãn',
};

export function CheckinModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { dataClient, user, preferences } = useApp();
  const { occurrencesWithTask, updateOccurrence } = useTaskBoard();
  const timezone = preferences?.timezone ?? DEFAULT_TIMEZONE;
  const today = todayISODate(timezone);
  const nowHHMM = timeHHMMInTimezone(new Date(), timezone);
  const todaysOccs = occurrencesWithTask.filter((o) => o.occurrenceDate === today);
  const closedReports = todaysOccs.filter(
    (o) => effectiveStatus(o, today, o.task.recurrence.dailyDueTime, nowHHMM) === 'overdue',
  );
  const unconfirmed = todaysOccs.filter(
    (o) => (o.status === 'pending' || o.status === 'in_progress' || o.status === 'postponed') &&
      effectiveStatus(o, today, o.task.recurrence.dailyDueTime, nowHHMM) !== 'overdue',
  );

  const [decisions, setDecisions] = useState<Record<string, CheckinTaskDecision>>({});
  const [noTaskCompleted, setNoTaskCompleted] = useState(false);
  const [highlights, setHighlights] = useState('');
  const [personalNote, setPersonalNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setDecision(occId: string, decision: CheckinTaskDecision) {
    setDecisions((prev) => ({ ...prev, [occId]: decision }));
  }

  async function handleSave() {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      // Apply the user's explicit per-task decisions. We never auto-mark an
      // unconfirmed task as failed/done — only what the user chose here.
      for (const [occId, decision] of Object.entries(decisions)) {
        const statusMap: Record<CheckinTaskDecision, 'completed' | 'skipped' | 'postponed' | null> = {
          completed: 'completed',
          skipped: 'skipped',
          postponed: 'postponed',
          not_completed: null,
        };
        const status = statusMap[decision];
        if (status) await updateOccurrence(occId, { status });
      }

      const summary = buildCheckinSummary(
        user.id,
        today,
        todaysOccs,
        decisions,
        noTaskCompleted,
        highlights,
        personalNote,
      );
      await dataClient.saveCheckin(summary);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Tổng kết cuối ngày" onClose={onClose} wide>
      <div className="space-y-4">
        <label className="flex items-center gap-2 rounded-xl bg-surface2 p-3 text-sm">
          <input
            type="checkbox"
            checked={noTaskCompleted}
            onChange={(e) => setNoTaskCompleted(e.target.checked)}
          />
          Hôm nay tôi chưa hoàn thành được công việc nào.
        </label>

        {closedReports.length > 0 && (
          <div className="rounded-xl border border-danger/30 bg-danger/5 p-3">
            <p className="text-sm font-semibold text-danger">Đã đóng hạn báo cáo ({closedReports.length})</p>
            <p className="mt-1 text-xs text-muted">Các công việc này không còn nhận lựa chọn báo cáo muộn:</p>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {closedReports.map((o) => <li key={o.id}>• {o.task.title}</li>)}
            </ul>
          </div>
        )}

        {unconfirmed.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted">
              Công việc chưa xác nhận ({unconfirmed.length})
            </h3>
            <div className="space-y-2">
              {unconfirmed.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                  <span className="text-sm font-medium">{o.task.title}</span>
                  <div className="flex flex-wrap gap-1">
                    {(Object.keys(DECISION_LABEL) as CheckinTaskDecision[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDecision(o.id, d)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          decisions[o.id] === d ? 'bg-accent text-white' : 'bg-surface2 text-muted'
                        }`}
                      >
                        {DECISION_LABEL[d]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-sm font-medium">Thành tựu đáng chú ý hôm nay</label>
          <textarea className="input" rows={2} value={highlights} onChange={(e) => setHighlights(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Ghi chú cá nhân / suy nghĩ</label>
          <textarea className="input" rows={2} value={personalNote} onChange={(e) => setPersonalNote(e.target.value)} />
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Để sau
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={handleSave}>
            {busy ? 'Đang lưu...' : 'Lưu tổng kết'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
