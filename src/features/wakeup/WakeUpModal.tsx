import { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import type { useWakeUp } from './useWakeUp';

export function WakeUpModal({
  wakeUp,
  onClose,
}: {
  wakeUp: ReturnType<typeof useWakeUp>;
  onClose: () => void;
}) {
  const [answer, setAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm(value = answer) {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await wakeUp.confirm(value);
      setAnswer('');
      if (result.ok) onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Xác nhận thức dậy" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">Chào buổi sáng! Hãy xác nhận rằng bạn đã thức dậy.</p>
        {error && <p className="text-sm text-danger">{error}</p>}

        {wakeUp.challenge ? (
          <div className="space-y-3">
            {wakeUp.lastWrongAnswer && (
              <p className="text-sm text-danger">Chưa đúng, thử lại với câu hỏi mới bên dưới nhé.</p>
            )}
            <p className="font-medium">{wakeUp.challenge.prompt}</p>
            {wakeUp.challenge.choices ? (
              <div className="grid grid-cols-2 gap-2">
                {wakeUp.challenge.choices.map((choice) => (
                  <button
                    key={choice}
                    className="btn-secondary"
                    disabled={submitting}
                    onClick={() => void handleConfirm(choice)}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  className="input"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Nhập câu trả lời"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleConfirm();
                  }}
                />
                <button className="btn-primary" disabled={submitting || !answer} onClick={() => void handleConfirm()}>
                  Xác nhận
                </button>
              </div>
            )}
          </div>
        ) : (
          <button className="btn-primary w-full" disabled={submitting} onClick={() => void handleConfirm()}>
            Tôi đã thức dậy
          </button>
        )}
      </div>
    </Modal>
  );
}
