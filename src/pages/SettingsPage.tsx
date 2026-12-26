import { LogOut, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePushSubscription } from '../features/notifications/usePushSubscription';
import { CustomBackgroundCard } from '../features/settings/CustomBackgroundCard';
import { DataPrivacyCard } from '../features/settings/DataPrivacyCard';
import type { WakeUpChallengeDifficulty } from '../lib/wakeupChallenge';
import type { ColorMode, NotificationCategory, VisualTheme } from '../types';

const THEMES: { key: VisualTheme; label: string; swatch: [string, string] }[] = [
  { key: 'ocean', label: 'Đại dương', swatch: ['#2dd4bf', '#38bdf8'] },
  { key: 'sky', label: 'Bầu trời', swatch: ['#7aa6ff', '#ffb454'] },
  { key: 'cosmos', label: 'Vũ trụ', swatch: ['#a78bfa', '#f472b6'] },
  { key: 'forest', label: 'Rừng thiên nhiên', swatch: ['#4ade80', '#eab308'] },
];

const DIFFICULTY_LABELS: Record<WakeUpChallengeDifficulty, string> = {
  easy: 'Dễ',
  normal: 'Vừa',
  hard: 'Khó',
};

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  upcoming_task: 'Sắp đến giờ công việc',
  overdue_task: 'Công việc quá hạn',
  daily_review: 'Nhắc tổng kết cuối ngày',
  unconfirmed_tasks: 'Công việc chưa xác nhận',
  wake_up: 'Xác nhận thức dậy',
  goal_reminder: 'Nhắc nhở mục tiêu hằng ngày',
  goal_deadline: 'Mục tiêu sắp / đã quá hạn',
  weekly_summary: 'Tổng kết tuần',
  ai_suggestion: 'Gợi ý từ trợ lý AI',
};

const PUSH_STATE_LABEL: Record<string, string> = {
  unsupported: 'Trình duyệt này không hỗ trợ Web Push.',
  'no-key-configured': 'Chưa cấu hình VAPID key (VITE_VAPID_PUBLIC_KEY) — xem DEPLOYMENT.md.',
  unsubscribed: 'Chưa bật thông báo đẩy trên thiết bị này.',
  subscribed: 'Đã bật thông báo đẩy trên thiết bị này.',
};

export default function SettingsPage() {
  const { user, preferences, updatePreferences, signOut, isSupabaseConfigured } = useApp();
  const push = usePushSubscription();

  if (!preferences) return <p className="text-sm text-muted">Đang tải...</p>;

  function setMode(mode: ColorMode) {
    updatePreferences({ colorMode: mode });
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">Cài đặt</h1>
        <p className="text-sm text-muted">
          {user?.displayName} {user?.email ? `· ${user.email}` : ''}
        </p>
      </header>

      <section className="card space-y-4 p-5">
        <h2 className="text-base font-bold tracking-tight">Giao diện</h2>
        <div className="flex gap-2">
          <button
            className={`btn-secondary flex-1 ${preferences.colorMode === 'dark' ? '!text-white !border-transparent' : ''}`}
            style={preferences.colorMode === 'dark' ? { backgroundImage: 'linear-gradient(135deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))' } : undefined}
            onClick={() => setMode('dark')}
          >
            <Moon className="h-4 w-4" /> Tối
          </button>
          <button
            className={`btn-secondary flex-1 ${preferences.colorMode === 'light' ? '!text-white !border-transparent' : ''}`}
            style={preferences.colorMode === 'light' ? { backgroundImage: 'linear-gradient(135deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))' } : undefined}
            onClick={() => setMode('light')}
          >
            <Sun className="h-4 w-4" /> Sáng
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {THEMES.map((t) => (
            <button
              key={t.key}
              onClick={() => updatePreferences({ theme: t.key })}
              className={`flex flex-col items-center gap-2 rounded-xl2 border-2 p-3 text-xs font-semibold tracking-tight transition-colors ${
                preferences.theme === t.key ? 'border-accent text-text' : 'border-border/70 text-muted hover:border-border'
              }`}
            >
              <span
                className="h-9 w-9 rounded-full shadow-glow-sm"
                style={{ backgroundImage: `linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[1]})` }}
              />
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <CustomBackgroundCard />

      <section className="card space-y-3 p-5">
        <h2 className="text-base font-bold tracking-tight">Múi giờ &amp; tổng kết</h2>
        <div>
          <label className="mb-1 block text-sm font-medium">Múi giờ (IANA)</label>
          <input
            className="input"
            value={preferences.timezone}
            onChange={(e) => updatePreferences({ timezone: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Giờ tổng kết cuối ngày</label>
          <input
            className="input"
            type="time"
            value={preferences.dailyReviewTime}
            onChange={(e) => updatePreferences({ dailyReviewTime: e.target.value })}
          />
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-base font-bold tracking-tight">Chế độ thức dậy nâng cao</h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={preferences.wakeUp.enabled}
            onChange={(e) => updatePreferences({ wakeUp: { ...preferences.wakeUp, enabled: e.target.checked } })}
          />
          Bật xác nhận thức dậy
        </label>
        {preferences.wakeUp.enabled && (
          <>
            <div>
              <label className="mb-1 block text-sm font-medium">Giờ thức dậy dự kiến</label>
              <input
                className="input"
                type="time"
                value={preferences.wakeUp.expectedTime}
                onChange={(e) =>
                  updatePreferences({ wakeUp: { ...preferences.wakeUp, expectedTime: e.target.value } })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Thời gian cho phép xác nhận (phút)</label>
              <input
                className="input"
                type="number"
                min={5}
                max={240}
                value={preferences.wakeUp.confirmWindowMinutes}
                onChange={(e) =>
                  updatePreferences({
                    wakeUp: { ...preferences.wakeUp, confirmWindowMinutes: Number(e.target.value) || 30 },
                  })
                }
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={preferences.wakeUp.challengeEnabled}
                onChange={(e) =>
                  updatePreferences({ wakeUp: { ...preferences.wakeUp, challengeEnabled: e.target.checked } })
                }
              />
              Yêu cầu hoàn thành thử thách nhỏ để xác nhận
            </label>
            {preferences.wakeUp.challengeEnabled && (
              <div>
                <label className="mb-1 block text-sm font-medium">Độ khó thử thách</label>
                <div className="flex gap-2">
                  {(Object.keys(DIFFICULTY_LABELS) as WakeUpChallengeDifficulty[]).map((d) => (
                    <button
                      key={d}
                      className={`btn-secondary flex-1 ${
                        preferences.wakeUp.challengeDifficulty === d ? '!bg-accent !text-white' : ''
                      }`}
                      onClick={() => updatePreferences({ wakeUp: { ...preferences.wakeUp, challengeDifficulty: d } })}
                    >
                      {DIFFICULTY_LABELS[d]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={preferences.wakeUp.snoozeAllowed}
                onChange={(e) =>
                  updatePreferences({ wakeUp: { ...preferences.wakeUp, snoozeAllowed: e.target.checked } })
                }
              />
              Cho phép hoãn (nhắc lại) nếu chưa muốn xác nhận ngay
            </label>
          </>
        )}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-base font-bold tracking-tight">Thông báo</h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={preferences.notificationPrefs.masterEnabled}
            onChange={(e) =>
              updatePreferences({
                notificationPrefs: { ...preferences.notificationPrefs, masterEnabled: e.target.checked },
              })
            }
          />
          Bật thông báo
        </label>

        {preferences.notificationPrefs.masterEnabled && (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(Object.keys(CATEGORY_LABELS) as NotificationCategory[]).map((cat) => (
                <label key={cat} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={preferences.notificationPrefs.categories[cat] !== false}
                    onChange={(e) =>
                      updatePreferences({
                        notificationPrefs: {
                          ...preferences.notificationPrefs,
                          categories: { ...preferences.notificationPrefs.categories, [cat]: e.target.checked },
                        },
                      })
                    }
                  />
                  {CATEGORY_LABELS[cat]}
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium">Giờ yên tĩnh — từ</label>
                <input
                  className="input"
                  type="time"
                  value={preferences.notificationPrefs.quietHoursStart ?? ''}
                  onChange={(e) =>
                    updatePreferences({
                      notificationPrefs: {
                        ...preferences.notificationPrefs,
                        quietHoursStart: e.target.value || null,
                      },
                    })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">đến</label>
                <input
                  className="input"
                  type="time"
                  value={preferences.notificationPrefs.quietHoursEnd ?? ''}
                  onChange={(e) =>
                    updatePreferences({
                      notificationPrefs: {
                        ...preferences.notificationPrefs,
                        quietHoursEnd: e.target.value || null,
                      },
                    })
                  }
                />
              </div>
            </div>
            <p className="text-xs text-muted">Để trống cả hai ô để tắt giờ yên tĩnh.</p>
          </>
        )}

        <div className="border-t border-border pt-3">
          <h3 className="mb-1 text-sm font-semibold">Thông báo đẩy (Web Push)</h3>
          <p className="text-xs text-muted">{PUSH_STATE_LABEL[push.state]}</p>
          {push.error && <p className="text-xs text-danger">{push.error}</p>}
          {(push.state === 'unsubscribed' || push.state === 'subscribed') && (
            <button
              className={push.state === 'subscribed' ? 'btn-secondary mt-2' : 'btn-primary mt-2'}
              disabled={push.busy}
              onClick={push.state === 'subscribed' ? push.unsubscribe : push.subscribe}
            >
              {push.state === 'subscribed' ? 'Tắt thông báo đẩy trên thiết bị này' : 'Bật thông báo đẩy'}
            </button>
          )}
          <p className="mt-2 text-xs text-muted">
            Khi tắt ứng dụng, thông báo đẩy chỉ thực sự gửi được khi dự án đã triển khai (deploy) với VAPID key và
            Netlify Scheduled Function đang chạy — xem DEPLOYMENT.md. Khi ứng dụng đang mở, thông báo trong ứng dụng
            và thông báo trình duyệt (nếu đã cấp quyền) luôn hoạt động không cần hạ tầng này.
          </p>
        </div>
      </section>

      <section className="card space-y-2 p-5">
        <h2 className="text-base font-bold tracking-tight">Tài khoản</h2>
        <p className="text-xs text-muted">
          {isSupabaseConfigured
            ? 'Dữ liệu được lưu trên Supabase.'
            : 'Chế độ demo: dữ liệu chỉ lưu trên trình duyệt này.'}
        </p>
        <button className="btn-danger" onClick={signOut}>
          <LogOut className="h-4 w-4" /> Đăng xuất
        </button>
      </section>

      <DataPrivacyCard />
    </div>
  );
}
