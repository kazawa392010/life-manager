import { useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useGoals } from '../features/goals/useGoals';
import { GoalCard } from '../features/goals/GoalCard';
import { GoalFormModal } from '../features/goals/GoalFormModal';
import type { Goal } from '../types';
import { nowISO } from '../lib/dates';

export default function GoalsPage() {
  const {
    goals,
    milestonesByGoal,
    loading,
    error,
    createGoal,
    updateGoal,
    deleteGoal,
    addMilestone,
    toggleMilestone,
    deleteMilestone,
  } = useGoals();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Goal | undefined>();
  const navigate = useNavigate();

  const active = goals.filter((g) => g.status === 'active');
  const completed = goals.filter((g) => g.status === 'completed');

  return (
    <div className="space-y-5">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="page-title">Mục tiêu</h1>
        <button className="btn-primary w-full sm:w-auto" onClick={() => { setEditing(undefined); setShowForm(true); }}>
          <Plus className="h-4 w-4" /> Mục tiêu mới
        </button>
      </header>

      {error && <p className="text-sm text-danger">{error}</p>}
      {loading && goals.length === 0 && <p className="text-sm text-muted">Đang tải...</p>}

      {!loading && active.length === 0 && completed.length === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon">
            <Sparkles className="h-6 w-6" />
          </span>
          <p className="text-sm text-muted">
            Chưa có mục tiêu nào. Mục tiêu lớn bắt đầu từ một bước nhỏ, hãy tạo mục tiêu đầu tiên của bạn.
          </p>
        </div>
      )}

      {active.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-label text-muted">Đang theo đuổi</h2>
          <div className="goals-grid">
          {active.map((g) => (
            <GoalCard
              key={g.id}
              goal={g}
              milestones={milestonesByGoal[g.id] ?? []}
              onEdit={() => { setEditing(g); setShowForm(true); }}
              onDelete={() => deleteGoal(g.id)}
              onAddMilestone={(title, targetDate) => addMilestone(g.id, title, targetDate)}
              onToggleMilestone={toggleMilestone}
              onDeleteMilestone={deleteMilestone}
              onComplete={() => updateGoal(g.id, { status: 'completed', progressPercent: 100, completedAt: nowISO() })}
              onAiBreakdown={() => navigate(`/assistant?goal=${g.id}`)}
            />
          ))}
          </div>
        </section>
      )}

      {completed.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-label text-muted">Đã hoàn thành</h2>
          <div className="goals-grid">
          {completed.map((g) => (
            <GoalCard
              key={g.id}
              goal={g}
              milestones={milestonesByGoal[g.id] ?? []}
              onEdit={() => { setEditing(g); setShowForm(true); }}
              onDelete={() => deleteGoal(g.id)}
              onAddMilestone={(title, targetDate) => addMilestone(g.id, title, targetDate)}
              onToggleMilestone={toggleMilestone}
              onDeleteMilestone={deleteMilestone}
              onComplete={() => {}}
            />
          ))}
          </div>
        </section>
      )}

      {showForm && (
        <GoalFormModal
          initial={editing}
          onClose={() => setShowForm(false)}
          onSubmit={async (input) => {
            if (editing) await updateGoal(editing.id, input);
            else await createGoal(input);
          }}
        />
      )}
    </div>
  );
}
