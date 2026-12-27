import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { getDataClient, isSupabaseConfigured, type DataClient } from '../lib/dataClient';
import type { AuthUser, UserPreferences } from '../types';
import { useAutoRefresh } from '../lib/useAutoRefresh';

interface AppContextValue {
  dataClient: DataClient;
  isSupabaseConfigured: boolean;
  user: AuthUser | null;
  preferences: UserPreferences | null;
  loading: boolean;
  error: string | null;
  refreshPreferences: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  signOut: () => Promise<void>;
  startLocalDemo: (displayName: string) => Promise<void>;
  reloadUser: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const dataClient = useMemo(() => getDataClient(), []);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadForUser = useCallback(
    async (u: AuthUser | null) => {
      setUser(u);
      if (u) {
        try {
          const prefs = await dataClient.getPreferences(u.id);
          setPreferences(prefs);
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        }
      } else {
        setPreferences(null);
      }
    },
    [dataClient],
  );

  const reloadUser = useCallback(async () => {
    setLoading(true);
    try {
      const u = await dataClient.getCurrentUser();
      await loadForUser(u);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [dataClient, loadForUser]);

  useEffect(() => {
    void reloadUser();
  }, [reloadUser]);

  const refreshPreferences = useCallback(async () => {
    if (!user) return;
    const prefs = await dataClient.getPreferences(user.id);
    setPreferences(prefs);
  }, [dataClient, user]);

  // Refresh shared preferences after returning to the app and periodically.
  useAutoRefresh(refreshPreferences);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      if (!user) return;
      const next = await dataClient.updatePreferences(user.id, patch);
      setPreferences(next);
    },
    [dataClient, user],
  );

  const signOut = useCallback(async () => {
    await dataClient.signOut();
    setUser(null);
    setPreferences(null);
  }, [dataClient]);

  const startLocalDemo = useCallback(
    async (displayName: string) => {
      const u = await dataClient.signInOrCreateLocalProfile(displayName);
      await loadForUser(u);
    },
    [dataClient, loadForUser],
  );

  // Apply theme + color mode to <html> as soon as preferences are known.
  useEffect(() => {
    const root = document.documentElement;
    if (preferences) {
      root.setAttribute('data-mode', preferences.colorMode);
      root.setAttribute('data-theme', preferences.theme);
    } else {
      root.setAttribute('data-mode', 'dark');
      root.setAttribute('data-theme', 'ocean');
    }
  }, [preferences]);

  const value: AppContextValue = {
    dataClient,
    isSupabaseConfigured,
    user,
    preferences,
    loading,
    error,
    refreshPreferences,
    updatePreferences,
    signOut,
    startLocalDemo,
    reloadUser,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp() must be used within <AppProvider>');
  return ctx;
}
