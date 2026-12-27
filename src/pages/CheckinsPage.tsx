import { useState } from 'react';
import { CalendarCheck2, Plus } from 'lucide-react';
import { useCheckinHistory } from '../features/checkin/useCheckin';
import { CheckinModal } from '../features/checkin/CheckinModal';
import { useApp } from '../context/AppContext';
import { formatHumanDate } from '../lib/dates';

export default function CheckinsPage() {
  const { history, loading, error, refresh } = useCheckinHistory();
  const { preferences } = useApp();
  const [showModal, setShowModal] = useState(false);

  return (
    <div className="space-y-5">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="page-title">Tổng kết cuối ngày</h1>
        <button className="btn-primary w-full sm:w-auto" onClick={() => setShowModal(true)}>
          <Plus className="h-4 w-4" /> Tổng kết hôm nay
        </button>
      </header>

      {error && <p className="text-sm text-danger">{error}</p>}
      {loading && history.length === 0 && <p className="text-sm text-muted">Đang tải...</p>}

      {!loading && history.length === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon">
            <CalendarCheck2 className="h-6 w-6" />
          </span>
          <p className="text-sm text-muted">
            Chưa có tổng kết nào. Cuối ngày, hãy dành một phút để nhìn lại những gì bạn đã làm được.
          </p>
        </div>
      )}

      <div className="checkins-grid">
        {history.map((c) => (
          <div key={c.id} className="card p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-medium">
                <CalendarCheck2 className="h-4 w-4 text-accent" />
                {formatHumanDate(c.checkinDate, preferences?.timezone)}
              </div>
              <span className="badge bg-accent/15 text-accent">
                {Math.round(c.completionRate * 100)}% hoàn thành
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-4">
              <Stat label="Kế hoạch" value={c.totalPlanned} />
              <Stat label="Hoàn thành" value={c.totalCompleted} />
              <Stat label="Chưa xong" value={c.totalNotCompleted} />
              <Stat label="Bỏ qua" value={c.totalSkipped} />
            </div>
            {c.noTaskCompleted && (
              <p className="mt-2 text-sm italic text-muted">"Hôm nay tôi chưa hoàn thành được công việc nào."</p>
            )}
            {c.highlights && (
              <p className="mt-2 text-sm">
                <span className="font-medium">Thành tựu: </span>
                {c.highlights}
              </p>
            )}
            {c.personalNote && (
              <p className="mt-1 text-sm text-muted">
                <span className="font-medium">Ghi chú: </span>
                {c.personalNote}
              </p>
            )}
          </div>
        ))}
      </div>

      {showModal && <CheckinModal onClose={() => setShowModal(false)} onSaved={refresh} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-surface2 px-2 py-1.5 text-center">
      <div className="text-sm font-semibold text-text">{value}</div>
      <div>{label}</div>
    </div>
  );
}
