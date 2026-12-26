import { useState } from 'react';
import { Bot, Check, ChevronDown, ChevronUp, Flag, Pencil, Plus, Trash2 } from 'lucide-react';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { formatHumanDate, todayISODate, daysBetweenISO } from '../../lib/dates';
import { useApp } from '../../context/AppContext';
import type { Goal, GoalMilestone } from '../../types';

const TIMEFRAME_LABEL: Record<string, string> = { short: 'Ngắn hạn', medium: 'Trung hạn', long: 'Dài hạn' };

export function GoalCard({
  goal,
  milestones,
  onEdit,
  onDelete,
  onAddMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  onComplete,
  onAiBreakdown,
}: {
  goal: Goal;
  milestones: GoalMilestone[];
  onEdit: () => void;
  onDelete: () => void;
  onAddMilestone: (title: string, targetDate: string | null) => void;
  onToggleMilestone: (id: string, isDone: boolean) => void;
  onDeleteMilestone: (id: string) => void;
  onComplete: () => void;
  /** Phase 2 — optional so GoalCard stays usable without the assistant
   * feature wired up. When provided, shows a button that sends the user to
   * the assistant with a pre-filled "break this goal down" request. */
  onAiBreakdown?: () => void;
}) {
  const { preferences } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [newMilestone, setNewMilestone] = useState('');
  const today = todayISODate(preferences?.timezone);

  const daysLeft = goal.dueDate ? daysBetweenISO(today, goal.dueDate) : null;
  const isOverdue = goal.status === 'active' && daysLeft !== null && daysLeft < 0;
  const isNearDue = goal.status === 'active' && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7;

  return (
    <div className="card p-4 transition-shadow hover:shadow-card-lg">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge bg-surface2 text-muted">{TIMEFRAME_LABEL[goal.timeframe]}</span>
            {goal.status === 'completed' && <span className="badge bg-success/15 text-success">Đã hoàn thành</span>}
            {isOverdue && <span className="badge bg-danger/15 text-danger">Quá hạn</span>}
            {isNearDue && <span className="badge bg-warning/15 text-warning">Sắp đến hạn</span>}
          </div>
          <h3 className="mt-1.5 font-bold tracking-tight">{goal.title}</h3>
          {goal.reason && <p className="mt-0.5 text-sm text-muted">{goal.reason}</p>}
        </div>
        <div className="flex shrink-0 gap-1">
          {onAiBreakdown && goal.status === 'active' && (
            <button className="btn-ghost !p-1.5 text-accent" onClick={onAiBreakdown} aria-label="Chia nhỏ bằng AI" title="Chia nhỏ bằng AI">
              <Bot className="h-4 w-4" />
            </button>
          )}
          <button className="btn-ghost !p-1.5" onClick={onEdit} aria-label="Sửa">
            <Pencil className="h-4 w-4" />
          </button>
          <button className="btn-ghost !p-1.5 text-danger" onClick={onDelete} aria-label="Xóa">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs text-muted">
          <span>Tiến độ</span>
          <span>{goal.progressPercent}%</span>
        </div>
        <ProgressBar percent={goal.progressPercent} />
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span>{goal.dueDate ? `Hạn: ${formatHumanDate(goal.dueDate, preferences?.timezone)}` : 'Không hạn'}</span>
        <button className="flex items-center gap-1 text-accent" onClick={() => setExpanded((v) => !v)}>
          Cột mốc ({milestones.length}) {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {milestones.map((m) => (
            <div key={m.id} className="flex items-center gap-2 text-sm">
              <button
                onClick={() => onToggleMilestone(m.id, !m.isDone)}
                className={`flex h-5 w-5 items-center justify-center rounded border-2 ${
                  m.isDone ? 'border-success bg-success text-white' : 'border-border'
                }`}
              >
                {m.isDone && <Check className="h-3 w-3" />}
              </button>
              <span className={`flex-1 ${m.isDone ? 'text-muted line-through' : ''}`}>{m.title}</span>
              {m.targetDate && <span className="text-xs text-muted">{m.targetDate}</span>}
              <button className="text-muted hover:text-danger" onClick={() => onDeleteMilestone(m.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newMilestone.trim()) return;
              onAddMilestone(newMilestone.trim(), null);
              setNewMilestone('');
            }}
          >
            <input
              className="input !py-1.5 text-sm"
              placeholder="Thêm cột mốc..."
              value={newMilestone}
              onChange={(e) => setNewMilestone(e.target.value)}
            />
            <button type="submit" className="btn-secondary !px-2.5">
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {goal.status === 'active' && (
        <button className="btn-secondary mt-3 w-full" onClick={onComplete}>
          <Flag className="h-4 w-4" /> Đánh dấu đã hoàn thành mục tiêu
        </button>
      )}
    </div>
  );
}
