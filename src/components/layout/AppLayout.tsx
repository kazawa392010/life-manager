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
      <div className="relative z-[1] flex min-w-0 flex-1 flex-col">
        <DemoBanner />
        <WakeUpGate />
        <div className="flex items-center justify-end gap-2 px-4 pt-3 md:px-8">
          <SyncStatusBadge />
          <NotificationBell />
        </div>
        <main className="app-main min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-8">
            <Outlet />
          </div>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
