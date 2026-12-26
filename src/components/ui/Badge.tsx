import type { TaskOccurrenceStatus } from '../../types';

const STATUS_STYLES: Record<TaskOccurrenceStatus, string> = {
  pending: 'bg-surface2 text-muted',
  in_progress: 'bg-accent/15 text-accent',
  completed: 'bg-success/15 text-success',
  skipped: 'bg-muted/15 text-muted',
  postponed: 'bg-warning/15 text-warning',
  overdue: 'bg-danger/15 text-danger',
};

export function StatusBadge({ status, label }: { status: TaskOccurrenceStatus; label: string }) {
  return <span className={`badge ${STATUS_STYLES[status]}`}>{label}</span>;
}

const PRIORITY_STYLES: Record<string, string> = {
  low: 'bg-surface2 text-muted',
  medium: 'bg-accent/15 text-accent',
  high: 'bg-warning/15 text-warning',
  urgent: 'bg-danger/15 text-danger',
};

export function PriorityBadge({ priority, label }: { priority: string; label: string }) {
  return <span className={`badge ${PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.medium}`}>{label}</span>;
}
