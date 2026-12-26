import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import type { AiAction, AiActionResult } from '../../types';
import { describeActionPayload } from './formatAction';

export function ActionCard({
  action,
  result,
}: {
  action: AiAction;
  result?: AiActionResult;
  // Kept optional so existing callers do not need a separate migration.
  onApply?: () => Promise<void>;
}) {
  const description = describeActionPayload(action);

  return (
    <div className="card space-y-2 border-accent/30 bg-surface2/60 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{action.summary}</p>
          {description && <p className="text-xs text-muted">{description}</p>}
        </div>
      </div>
      {!result && (
        <p className="flex items-center gap-1 text-xs text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> AI đang tự động thực hiện...
        </p>
      )}
      {result?.status === 'applied' && (
        <p className="flex items-center gap-1 text-xs text-success">
          <CheckCircle2 className="h-3.5 w-3.5" /> {result.message}
        </p>
      )}
      {result?.status === 'error' && (
        <p className="flex items-center gap-1 text-xs text-danger">
          <XCircle className="h-3.5 w-3.5" /> {result.message}
        </p>
      )}
    </div>
  );
}
