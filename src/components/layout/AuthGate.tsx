import React, { useState } from 'react';
import { Compass, Loader2, Waves } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SceneDecor } from './SceneDecor';

function Brand() {
  return (
    <div className="mb-6 flex items-center gap-3">
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-glow"
        style={{ backgroundImage: 'linear-gradient(135deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))' }}
      >
        <Waves className="h-6 w-6" />
      </span>
      <span className="font-sans text-2xl font-bold tracking-tight text-text">Hành Trình</span>
    </div>
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading, isSupabaseConfigured } = useApp();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-bg text-text">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </div>
    );
  }

  if (!user) {
    return isSupabaseConfigured ? <SupabaseAuthScreen /> : <LocalDemoAuthScreen />;
  }

  return <>{children}</>;
}

function LocalDemoAuthScreen() {
  const { startLocalDemo } = useApp();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleStart(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await startLocalDemo(name.trim() || 'Bạn');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-4" data-mode="dark" data-theme="ocean">
      <SceneDecor theme="ocean" />
      <div className="card relative w-full max-w-sm p-8 animate-pop">
        <Brand />
        <p className="mb-6 text-sm text-muted">
          Chế độ demo cục bộ: dữ liệu được lưu ngay trên trình duyệt này, chưa kết nối Supabase. Xem{' '}
          <code className="text-accent">DEPLOYMENT.md</code> để bật tài khoản thật.
        </p>
        <form onSubmit={handleStart} className="space-y-3">
          <label className="block text-sm font-medium text-text">Tên hiển thị của bạn</label>
          <input
            className="input"
            placeholder="Ví dụ: Minh"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
            Bắt đầu hành trình
          </button>
        </form>
      </div>
    </div>
  );
}

function SupabaseAuthScreen() {
  const { dataClient, reloadUser } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signin') {
        await dataClient.signInWithPassword(email, password);
      } else {
        await dataClient.signUpWithPassword(email, password, displayName);
      }
      await reloadUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-4" data-mode="dark" data-theme="ocean">
      <SceneDecor theme="ocean" />
      <div className="card relative w-full max-w-sm p-8 animate-pop">
        <Brand />
        <div className="tab-bar mb-4">
          <button
            className={`tab-btn flex-1 ${mode === 'signin' ? 'tab-btn-active' : ''}`}
            onClick={() => setMode('signin')}
            type="button"
          >
            Đăng nhập
          </button>
          <button
            className={`tab-btn flex-1 ${mode === 'signup' ? 'tab-btn-active' : ''}`}
            onClick={() => setMode('signup')}
            type="button"
          >
            Đăng ký
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <input
              className="input"
              placeholder="Tên hiển thị"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          )}
          <input
            className="input"
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="input"
            type="password"
            placeholder="Mật khẩu"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        </form>
      </div>
    </div>
  );
}
