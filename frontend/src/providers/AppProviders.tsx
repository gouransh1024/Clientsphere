'use client';
import React, { createContext, useContext, useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthUser } from '@/lib/types';
import { apiFetch } from '@/lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  canAccess: (moduleKey: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const savedToken = localStorage.getItem('cs_access_token');
      const savedRefresh = localStorage.getItem('cs_refresh_token');
      const savedUser = localStorage.getItem('cs_user');
      if (savedToken && savedUser) {
        setToken(savedToken);
        setRefreshToken(savedRefresh);
        setUser(JSON.parse(savedUser));
      }
    } catch {
      // ignore storage issues
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ accessToken: string; refreshToken: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(data.accessToken);
    setRefreshToken(data.refreshToken);
    setUser(data.user);
    localStorage.setItem('cs_access_token', data.accessToken);
    localStorage.setItem('cs_refresh_token', data.refreshToken);
    localStorage.setItem('cs_user', JSON.stringify(data.user));
    queryClient.clear();
  };

  const logout = async () => {
    try {
      if (refreshToken) {
        await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) });
      }
    } catch {
      // ignore logout error
    }
    setToken(null);
    setRefreshToken(null);
    setUser(null);
    localStorage.removeItem('cs_access_token');
    localStorage.removeItem('cs_refresh_token');
    localStorage.removeItem('cs_user');
    queryClient.clear();
  };

  const canAccess = (moduleKey: string) => {
    if (!user) return false;
    return user.allowedModules.includes(moduleKey);
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user, token, isLoading, login, logout, canAccess }}>
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AppProviders');
  return ctx;
}
