import { CheckCircle2, CloudOff, Loader2, WifiOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { SyncState } from '../../lib/syncStatus';
import { useSyncStatus } from './useSyncStatus';

/** Local-demo mode already has an unambiguous, always-visible sync story
 * via DemoBanner ("chưa lưu server") — this badge only adds information in
 * Supabase mode, where "saved" actually means something (see
 * src/lib/syncStatus.ts). */
export function SyncStatusBadge() {
  const { isSupabaseConfigured } = useApp();
  const { state, message } = useSyncStatus();

  if (!isSupabaseConfigured) return null;
  if (state === 'idle') return null;

  const config: Record<SyncState, { icon: JSX.Element; label: string; className: string }> = {
    idle: { icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: '', className: '' },
    syncing: {
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
      label: 'Đang đồng bộ…',
      className: 'text-muted',
    },
    saved: {
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      label: 'Đã lưu',
      className: 'text-success',
    },
    pending: {
      icon: <WifiOff className="h-3.5 w-3.5" />,
      label: message ?? 'Đang chờ kết nối…',
      className: 'text-warning',
    },
    error: {
      icon: <CloudOff className="h-3.5 w-3.5" />,
      label: message ? `Đồng bộ thất bại: ${message}` : 'Đồng bộ thất bại',
      className: 'text-danger',
    },
  };

  const { icon, label, className } = config[state];

  return (
    <div
      className={`flex max-w-[220px] items-center gap-1.5 truncate rounded-full bg-surface2 px-2.5 py-1 text-xs font-medium ${className}`}
      title={label}
    >
      {icon}
      <span className="truncate">{label}</span>
    </div>
  );
}
