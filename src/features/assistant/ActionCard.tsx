import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { AiAction, AiActionResult } from '../../types';
import { actionRequiresApproval, describeActionPayload } from './formatAction';

export function ActionCard({
  action,
  result,
  onApply,
}: {
  action: AiAction;
  result?: AiActionResult;
  onApply: () => Promise<void>;
}) {
  const [applying, setApplying] = useState(false);
  const needsApproval = actionRequiresApproval(action);
  const description = describeActionPayload(action);

  async function handleClick() {
    setApplying(true);
    try {
      await onApply();
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="card space-y-2 border-accent/30 bg-surface2/60 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{action.summary}</p>
          {description && <p className="text-xs text-muted">{description}</p>}
        </div>
        {needsApproval && !result && (
          <button type="button" className="btn-primary shrink-0 px-3 py-1.5 text-xs" onClick={handleClick} disabled={applying}>
            {applying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Áp dụng'}
          </button>
        )}
      </div>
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
