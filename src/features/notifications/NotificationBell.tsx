import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Check, CheckCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNotifications } from './useNotifications';
import { formatHumanDateTime } from '../../lib/dates';
import { routeForCategory } from '../../lib/pushPayload';
import { useNavigate } from 'react-router-dom';

export function NotificationBell() {
  const { preferences } = useApp();
  const { notifications, unreadCount, permission, requestPermission, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  if (!preferences?.notificationPrefs.masterEnabled) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        className="btn-ghost relative !p-2"
        onClick={() => setOpen((v) => !v)}
        aria-label="Thông báo"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="card absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-80 overflow-y-auto p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold">Thông báo</h3>
            {notifications.length > 0 && (
              <button className="btn-ghost !p-1 text-xs" onClick={() => void markAllRead()}>
                <CheckCheck className="h-3.5 w-3.5" /> Đánh dấu tất cả
              </button>
            )}
          </div>

          {permission === 'default' && (
            <button
              className="btn-secondary mb-2 w-full !py-1.5 text-xs"
              onClick={() => void requestPermission()}
            >
              <BellRing className="h-3.5 w-3.5" /> Bật thông báo trình duyệt
            </button>
          )}

          {notifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">Chưa có thông báo nào.</p>
          ) : (
            <ul className="space-y-1">
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    className={`w-full rounded-lg p-2 text-left text-sm transition-colors hover:bg-surface2 ${
                      n.isRead ? '' : 'bg-accent/10'
                    }`}
                    onClick={() => {
                      void markRead(n.id);
                      setOpen(false);
                      navigate(routeForCategory(n.category));
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">{n.title}</span>
                      {!n.isRead && <Check className="mt-0.5 h-3 w-3 shrink-0 text-accent" />}
                    </div>
                    {n.body && <p className="text-xs text-muted">{n.body}</p>}
                    <p className="mt-0.5 text-[10px] text-muted">
                      {formatHumanDateTime(n.createdAt, preferences?.timezone)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
