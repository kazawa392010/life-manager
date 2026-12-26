// ===========================================================================
// feature_6_advanced_wake_up — mounted once, globally (src/components/layout/AppLayout.tsx),
// so wake-up confirmation surfaces no matter which page the user is on, the
// same way a real alarm app would nag across the whole device rather than
// only on one screen.
//
// Deliberately NOT a blocking/unclosable modal: the banner stays until
// confirmed (or snoozed, if allowed), but the person can always keep using
// the rest of the app — consistent with how the motivation-dip banner on
// TodayPage works, and with this project's general stance against coercive
// UI (see PROJECT_STATUS.md on ai_action_security / "never silently force").
// ===========================================================================

import { useState } from 'react';
import { Sunrise } from 'lucide-react';
import { useWakeUp } from './useWakeUp';
import { WakeUpModal } from './WakeUpModal';

const SNOOZE_MINUTES = 10;

export function WakeUpGate() {
  const wakeUp = useWakeUp();
  const [modalOpen, setModalOpen] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(null);

  if (!wakeUp.isDue) return null;
  if (snoozedUntil && Date.now() < snoozedUntil) return null;

  return (
    <>
      <div className="flex items-center gap-3 border-b border-warning/30 bg-warning/10 px-4 py-2 text-sm md:px-8">
        <Sunrise className="h-4 w-4 shrink-0 text-warning" />
        <span className="flex-1">Đã đến giờ thức dậy bạn đặt — xác nhận để bắt đầu ngày mới.</span>
        <button className="btn-primary !px-3 !py-1 text-xs" onClick={() => setModalOpen(true)}>
          Xác nhận
        </button>
        {wakeUp.snoozeAllowed && (
          <button
            className="btn-ghost !px-2 !py-1 text-xs"
            onClick={() => setSnoozedUntil(Date.now() + SNOOZE_MINUTES * 60_000)}
          >
            Để sau {SNOOZE_MINUTES} phút
          </button>
        )}
      </div>
      {modalOpen && <WakeUpModal wakeUp={wakeUp} onClose={() => setModalOpen(false)} />}
    </>
  );
}
