import { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import type { Task, TaskKind, TaskPriority } from '../../types';
import { compareISODate, todayISODate } from '../../lib/dates';
import { useApp } from '../../context/AppContext';

const KIND_LABEL: Record<TaskKind, string> = {
  one_off: 'Một lần',
  daily: 'Hằng ngày',
  weekly: 'Hằng tuần',
  custom_days: 'Các thứ được chọn',
  date_range: 'Trong một khoảng thời gian',
};
const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function TaskFormModal({
  initial,
  onClose,
  onSubmit,
}: {
  initial?: Task;
  onClose: () => void;
  onSubmit: (input: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}) {
  const { user, preferences } = useApp();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [category, setCategory] = useState(initial?.category ?? '');
  const [priority, setPriority] = useState<TaskPriority>(initial?.priority ?? 'medium');
  const [kind, setKind] = useState<TaskKind>(initial?.kind ?? 'one_off');
  const [scheduledDate, setScheduledDate] = useState(initial?.scheduledDate ?? todayISODate(preferences?.timezone));
  const [startTime, setStartTime] = useState(initial?.startTime ?? '');
  const [endTime, setEndTime] = useState(initial?.endTime ?? '');
  const [estimatedDurationMinutes, setEstimatedDurationMinutes] = useState(
    initial?.estimatedDurationMinutes?.toString() ?? '',
  );
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [dailyDueTime, setDailyDueTime] = useState(initial?.recurrence.dailyDueTime ?? '');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(initial?.recurrence.daysOfWeek ?? []);
  const [rangeStart, setRangeStart] = useState(initial?.recurrence.rangeStart ?? todayISODate(preferences?.timezone));
  const [rangeEnd, setRangeEnd] = useState(initial?.recurrence.rangeEnd ?? '');
  const [requiresEvidence, setRequiresEvidence] = useState(initial?.requiresEvidence ?? false);
  const [notifyEnabled, setNotifyEnabled] = useState(initial?.notification.enabled ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleDay(d: number) {
    setDaysOfWeek((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!title.trim()) {
      setError('Vui lòng nhập tên công việc.');
      return;
    }
    if ((kind === 'weekly' || kind === 'custom_days') && daysOfWeek.length === 0) {
      setError('Vui lòng chọn ít nhất một ngày trong tuần.');
      return;
    }
    if (kind === 'date_range' && (!rangeStart || !rangeEnd)) {
      setError('Vui lòng chọn ngày bắt đầu và kết thúc.');
      return;
    }
    if (kind === 'date_range' && compareISODate(rangeEnd, rangeStart) < 0) {
      setError('Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.');
      return;
    }
    if (kind !== 'one_off' && dailyDueTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dailyDueTime)) {
      setError('Giờ hạn báo cáo không hợp lệ.');
      return;
    }
    if (estimatedDurationMinutes && (!Number.isFinite(Number(estimatedDurationMinutes)) || Number(estimatedDurationMinutes) <= 0)) {
      setError('Thời lượng dự kiến phải là số phút lớn hơn 0.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        userId: user.id,
        title: title.trim(),
        description,
        category,
        priority,
        kind,
        scheduledDate: kind === 'one_off' ? scheduledDate : undefined,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        estimatedDurationMinutes: estimatedDurationMinutes ? Number(estimatedDurationMinutes) : undefined,
        dueDate: dueDate || null,
        recurrence: {
          kind,
          daysOfWeek: kind === 'weekly' || kind === 'custom_days' ? daysOfWeek : undefined,
          rangeStart: kind === 'date_range' ? rangeStart : undefined,
          rangeEnd: kind === 'date_range' ? rangeEnd : undefined,
          recurrenceEndDate: initial?.recurrence.recurrenceEndDate ?? null,
          dailyDueTime: kind === 'one_off' ? undefined : dailyDueTime || undefined,
        },
        notification: { enabled: notifyEnabled, remindBeforeMinutes: notifyEnabled ? 15 : undefined },
        requiresEvidence,
        isArchived: false,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={initial ? 'Sửa công việc' : 'Thêm công việc mới'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-6">
        <div>
          <label className="mb-1 block text-sm font-medium">Tên công việc</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Danh mục</label>
            <input
              className="input"
              placeholder="Học tập, Sức khỏe, Công việc..."
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Độ ưu tiên</label>
            <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {Object.entries(PRIORITY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Mô tả</label>
          <textarea className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Loại lặp lại</label>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
            {Object.entries(KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {kind === 'one_off' && (
          <div>
            <label className="mb-1 block text-sm font-medium">Ngày thực hiện</label>
            <input
              className="input"
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
            />
          </div>
        )}

        {(kind === 'weekly' || kind === 'custom_days') && (
          <div>
            <label className="mb-1 block text-sm font-medium">Lặp vào các thứ</label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((label, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => toggleDay(idx)}
                  className={`h-9 w-11 rounded-lg text-sm font-medium transition-colors ${
                    daysOfWeek.includes(idx) ? 'bg-accent text-white' : 'bg-surface2 text-muted'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {kind === 'date_range' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium">Từ ngày</label>
              <input className="input" type="date" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Đến ngày</label>
              <input className="input" type="date" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium">Giờ bắt đầu</label>
            <input className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Giờ kết thúc</label>
            <input className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Thời lượng (phút)</label>
            <input
              className="input"
              type="number"
              min={1}
              step={1}
              value={estimatedDurationMinutes}
              onChange={(e) => setEstimatedDurationMinutes(e.target.value)}
            />
          </div>
        </div>

        {kind === 'one_off' ? (
          <div>
            <label className="mb-1 block text-sm font-medium">Hạn hoàn thành (ngày, tùy chọn)</label>
            <input className="input" type="date" value={dueDate ?? ''} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-sm font-medium">Hạn báo cáo mỗi ngày (giờ, tùy chọn)</label>
            <input className="input" type="time" value={dailyDueTime} onChange={(e) => setDailyDueTime(e.target.value)} />
            <p className="mt-1 text-xs text-muted">Áp dụng cho từng ngày công việc lặp lại theo múi giờ tài khoản.</p>
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-xl bg-surface2 p-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={requiresEvidence} onChange={(e) => setRequiresEvidence(e.target.checked)} />
            Bắt buộc có ảnh minh chứng khi hoàn thành
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={notifyEnabled} onChange={(e) => setNotifyEnabled(e.target.checked)} />
            Bật nhắc nhở cho công việc này
          </label>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Đang lưu...' : initial ? 'Lưu thay đổi' : 'Tạo công việc'}
          </button>
        </div>

        <p className="hidden border-t border-border/50 pt-4 text-center text-sm italic text-muted md:block">
          “Mỗi bước nhỏ được hoàn thành hôm nay sẽ mở đường cho mục tiêu lớn ngày mai.”
        </p>
      </form>
    </Modal>
  );
}
