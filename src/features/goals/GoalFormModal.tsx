import { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import type { Goal, GoalTimeframe, TaskPriority } from '../../types';
import { useApp } from '../../context/AppContext';

const TIMEFRAME_LABEL: Record<GoalTimeframe, string> = {
  short: 'Ngắn hạn',
  medium: 'Trung hạn',
  long: 'Dài hạn',
};
const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export function GoalFormModal({
  initial,
  onClose,
  onSubmit,
}: {
  initial?: Goal;
  onClose: () => void;
  onSubmit: (input: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'progressPercent' | 'completedAt'>) => Promise<void>;
}) {
  const { user } = useApp();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [reason, setReason] = useState(initial?.reason ?? '');
  const [timeframe, setTimeframe] = useState<GoalTimeframe>(initial?.timeframe ?? 'medium');
  const [priority, setPriority] = useState<TaskPriority>(initial?.priority ?? 'medium');
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [remindDaily, setRemindDaily] = useState(initial?.remindDaily ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!title.trim()) {
      setError('Vui lòng nhập tên mục tiêu.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        userId: user.id,
        title: title.trim(),
        description,
        reason,
        timeframe,
        priority,
        dueDate: dueDate || null,
        status: initial?.status ?? 'active',
        remindDaily,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={initial ? 'Sửa mục tiêu' : 'Mục tiêu mới'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Tên mục tiêu</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Mô tả</label>
          <textarea className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Lý do thực hiện</label>
          <textarea
            className="input"
            rows={2}
            placeholder="Vì sao mục tiêu này quan trọng với bạn?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-sm font-medium">Loại mục tiêu</label>
            <select className="input" value={timeframe} onChange={(e) => setTimeframe(e.target.value as GoalTimeframe)}>
              {Object.entries(TIMEFRAME_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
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
          <label className="mb-1 block text-sm font-medium">Hạn hoàn thành</label>
          <input className="input" type="date" value={dueDate ?? ''} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={remindDaily} onChange={(e) => setRemindDaily(e.target.checked)} />
          Nhắc tôi mỗi ngày về mục tiêu này
        </label>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Đang lưu...' : initial ? 'Lưu thay đổi' : 'Tạo mục tiêu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
