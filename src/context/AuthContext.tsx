import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, getInMemoryToken, setInMemoryToken, setOnUnauthorized } from '../lib/api.ts';
import type { ProvidersStatus, PublicUser } from '../types.ts';

interface AuthContextValue {
  user: PublicUser | null;
  loading: boolean;
  providersStatus: ProvidersStatus;
  refreshSession: () => Promise<PublicUser | null>;
  loginWithEmail: (email: string, password: string) => Promise<PublicUser>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<PublicUser>;
  logout: () => Promise<void>;
  setUser: (u: PublicUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_PROVIDERS_STATUS: ProvidersStatus = {
  googleConfigured: false,
  githubConfigured: false,
  geminiConfigured: false,
  databaseMode: 'local',
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [providersStatus, setProvidersStatus] = useState<ProvidersStatus>(DEFAULT_PROVIDERS_STATUS);

  const refreshSession = useCallback(async (): Promise<PublicUser | null> => {
    const ask = async (): Promise<Response> => {
      const token = getInMemoryToken();
      const headers = new Headers();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return fetch('/api/auth/me', { credentials: 'include', headers });
    };
    try {
      let res = await ask();
      // A cold start or a deploy answers 502/503/504 for a moment. That is not a sign-out,
      // so wait once and try again instead of dropping the person back to the login page.
      if (!res.ok && res.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        res = await ask();
      }
      if (res.status === 401) {
        setInMemoryToken(null);
        setUser(null);
        return null;
      }
      if (!res.ok) return null;
      const data = (await res.json()) as { token: string; user: PublicUser };
      setInMemoryToken(data.token);
      setUser(data.user);
      return data.user;
    } catch {
      // Offline or timed out: keep whatever session the person already had.
      return null;
    }
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setUser(null);
    });
    return () => {
      setOnUnauthorized(null);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const [statusRes] = await Promise.allSettled([
        apiRequest<ProvidersStatus>('/api/auth/providers-status'),
        refreshSession(),
      ]);
      if (active && statusRes.status === 'fulfilled') {
        setProvidersStatus(statusRes.value);
      }
      if (active) setLoading(false);
    }
    init();
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const loginWithEmail = async (email: string, password: string): Promise<PublicUser> => {
    const data = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setInMemoryToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const registerWithEmail = async (
    fullName: string,
    email: string,
    password: string,
  ): Promise<PublicUser> => {
    const data = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password }),
    });
    setInMemoryToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setInMemoryToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        providersStatus,
        refreshSession,
        loginWithEmail,
        registerWithEmail,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

