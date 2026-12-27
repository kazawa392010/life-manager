import { Outlet } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { DemoBanner } from './DemoBanner';
import { SceneDecor } from './SceneDecor';
import { CustomBackgroundLayer } from './CustomBackgroundLayer';
import { NotificationBell } from '../../features/notifications/NotificationBell';
import { WakeUpGate } from '../../features/wakeup/WakeUpGate';
import { SyncStatusBadge } from '../../features/sync/SyncStatusBadge';

export function AppLayout() {
  const { preferences } = useApp();
  const theme = preferences?.theme ?? 'ocean';

  return (
    <div className="app-shell relative flex overflow-hidden bg-bg">
      {theme === 'custom' && preferences?.customBackground?.storagePath ? (
        <CustomBackgroundLayer settings={preferences.customBackground} />
      ) : (
        <SceneDecor theme={theme} />
      )}
      <Sidebar />
      <div className="app-content relative z-[1] flex min-w-0 flex-1 flex-col">
        <DemoBanner />
        <WakeUpGate />
        <header className="app-topbar flex shrink-0 items-center justify-between gap-3 px-4 sm:px-6 xl:px-10">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-glow-sm md:hidden"
              style={{ backgroundImage: 'linear-gradient(135deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))' }}
            >
              <span className="text-sm font-bold">H</span>
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-text md:hidden">Hành Trình</p>
              <p className="hidden text-sm font-semibold tracking-tight text-text md:block">Không gian cá nhân</p>
              <p className="hidden text-xs text-muted md:block">Sắp xếp công việc, mục tiêu và tiến độ</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <SyncStatusBadge />
            <NotificationBell />
          </div>
        </header>
        <main className="app-main min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="page-frame">
            <Outlet />
          </div>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
