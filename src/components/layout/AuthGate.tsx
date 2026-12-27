import React, { useEffect, useRef, useState } from 'react';
import { Compass, Loader2, Waves } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { isAuthRateLimitError } from '../../lib/dataClient/supabase';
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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const submitInFlight = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown > 0]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitInFlight.current || cooldown > 0) return;
    submitInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signin') {
        await dataClient.signInWithPassword(username, password);
      } else {
        await dataClient.signUpWithPassword(username, password, username);
      }
      await reloadUser();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      if (isAuthRateLimitError(message)) setCooldown(60);
    } finally {
      submitInFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-4" data-mode="dark" data-theme="ocean">
      <SceneDecor theme="ocean" />
      <div className="card relative w-full max-w-sm p-8 animate-pop">
        <Brand />
        <p className="mb-4 text-xs leading-relaxed text-muted">Dữ liệu tài khoản dùng chung trên Supabase. Với tên đăng nhập tạo từ bản cũ, hệ thống sẽ tự kiểm tra định dạng tài khoản trước đây.</p>
        <div className="tab-bar mb-4">
          <button
            className={`tab-btn flex-1 ${mode === 'signin' ? 'tab-btn-active' : ''}`}
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            type="button"
            disabled={busy || cooldown > 0}
          >
            Đăng nhập
          </button>
          <button
            className={`tab-btn flex-1 ${mode === 'signup' ? 'tab-btn-active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            type="button"
            disabled={busy || cooldown > 0}
          >
            Đăng ký
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            className="input"
            placeholder={mode === 'signin' ? 'Tên đăng nhập hoặc email' : 'Tên đăng nhập'}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            pattern={mode === 'signup' ? '[A-Za-z0-9_.-]+' : undefined}
            title={mode === 'signup' ? 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, dấu gạch dưới hoặc dấu gạch ngang' : undefined}
            maxLength={mode === 'signup' ? 32 : 254}
            required
            disabled={busy || cooldown > 0}
          />
          <input
            className="input"
            type="password"
            placeholder="Mật khẩu"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            maxLength={72}
            disabled={busy || cooldown > 0}
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy || cooldown > 0}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {cooldown > 0
              ? `Thử lại sau ${cooldown}s`
              : mode === 'signin'
                ? 'Đăng nhập'
                : 'Tạo tài khoản'}
          </button>
        </form>
      </div>
    </div>
  );
}
