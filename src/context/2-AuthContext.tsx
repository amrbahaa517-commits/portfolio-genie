import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  apiRequest,
  getInMemoryToken,
  isGatewayError,
  setInMemoryToken,
  setOnUnauthorized,
} from '../lib/api.ts';
import type { ProvidersStatus, PublicUser } from '../types.ts';

/**
 * checking     - the session has not been verified yet in this page load
 * signed-in    - the server confirmed the person
 * signed-out   - the server answered 401: there is no session
 * unreachable  - the check could not be answered (cold start, offline, gateway error)
 *
 * Only signed-out may send someone to the login page. An unanswered check is
 * not a sign-out: bouncing to /login there is what made Back look like a logout.
 */
export type SessionStatus = 'checking' | 'signed-in' | 'signed-out' | 'unreachable';

interface AuthContextValue {
  user: PublicUser | null;
  loading: boolean;
  status: SessionStatus;
  providersStatus: ProvidersStatus;
  refreshSession: () => Promise<PublicUser | null>;
  retrySession: () => Promise<PublicUser | null>;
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

// A cold serverless function or a sleeping database can fail the first request
// of a visit, and the database handshake alone can take ten seconds. Waiting and
// asking again is cheaper than showing someone an error they cannot act on.
const RETRY_DELAYS_MS = [700, 1500, 3000, 5000];
const GATEWAY_RETRY_DELAYS_MS = [1000, 2500];

type SessionCheck =
  | { kind: 'user'; token: string; user: PublicUser }
  | { kind: 'signed-out' }
  | { kind: 'unreachable' };

async function askWhoIsSignedIn(): Promise<SessionCheck> {
  const headers = new Headers();
  const token = getInMemoryToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  try {
    const res = await fetch('/api/auth/me', { credentials: 'include', headers });
    if (res.status === 401) return { kind: 'signed-out' };
    if (!res.ok) return { kind: 'unreachable' };
    const data = (await res.json()) as { token?: string; user?: PublicUser };
    if (!data || !data.token || !data.user) return { kind: 'unreachable' };
    return { kind: 'user', token: data.token, user: data.user };
  } catch {
    return { kind: 'unreachable' };
  }
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [status, setStatus] = useState<SessionStatus>('checking');
  const [providersStatus, setProvidersStatus] = useState<ProvidersStatus>(DEFAULT_PROVIDERS_STATUS);
  const statusRef = useRef<SessionStatus>('checking');
  statusRef.current = status;

  const verifySession = useCallback(async (attempts = RETRY_DELAYS_MS.length + 1): Promise<PublicUser | null> => {
    const tries = Math.max(1, attempts);
    for (let attempt = 0; attempt < tries; attempt += 1) {
      if (attempt > 0) await wait(RETRY_DELAYS_MS[Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1)]);
      const result = await askWhoIsSignedIn();
      if (result.kind === 'user') {
        setInMemoryToken(result.token);
        setUser(result.user);
        setStatus('signed-in');
        return result.user;
      }
      if (result.kind === 'signed-out') {
        setInMemoryToken(null);
        setUser(null);
        setStatus('signed-out');
        return null;
      }
    }
    // Nobody told us this person is signed out. Keep a session we already had.
    setStatus((previous) => (previous === 'signed-in' ? 'signed-in' : 'unreachable'));
    return null;
  }, []);

  const refreshSession = useCallback(() => verifySession(2), [verifySession]);
  const retrySession = useCallback(() => {
    setStatus((previous) => (previous === 'signed-in' ? previous : 'checking'));
    return verifySession(5);
  }, [verifySession]);

  useEffect(() => {
    let active = true;
    apiRequest<ProvidersStatus>('/api/auth/providers-status')
      .then((value) => {
        if (active) setProvidersStatus(value);
      })
      .catch(() => {
        // Providers status only decorates the login buttons; the session check owns sign-in.
      });
    void verifySession();
    return () => {
      active = false;
    };
  }, [verifySession]);

  useEffect(() => {
    // One endpoint answering 401 is not proof the session is gone: a stale cached
    // token or a single failing route used to throw the person out of a session
    // the server still honoured. Ask who is signed in and let /api/auth/me decide.
    setOnUnauthorized(() => {
      void verifySession(2);
    });
    return () => {
      setOnUnauthorized(null);
    };
  }, [verifySession]);

  // A page restored from the back/forward cache keeps its old React state and
  // never re-runs the check above, so it can still believe nobody is signed in.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void verifySession(2);
    };
    const onOnline = () => {
      if (statusRef.current !== 'signed-in') void verifySession(2);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && statusRef.current === 'unreachable') void verifySession(2);
    };
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [verifySession]);

  const loginWithEmail = async (email: string, password: string): Promise<PublicUser> => {
    let data: { token: string; user: PublicUser } | null = null;
    for (let attempt = 0; attempt <= GATEWAY_RETRY_DELAYS_MS.length; attempt += 1) {
      if (attempt > 0) await wait(GATEWAY_RETRY_DELAYS_MS[attempt - 1]);
      try {
        data = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        break;
      } catch (err) {
        if (!isGatewayError(err) || attempt === GATEWAY_RETRY_DELAYS_MS.length) throw err;
      }
    }
    if (!data) throw new Error('Unable to sign in right now. Please try again.');
    setInMemoryToken(data.token);
    setUser(data.user);
    setStatus('signed-in');
    return data.user;
  };

  const registerWithEmail = async (
    fullName: string,
    email: string,
    password: string,
  ): Promise<PublicUser> => {
    let data: { token: string; user: PublicUser };
    try {
      data = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, password }),
      });
    } catch (err) {
      // A gateway error means the answer never came back, so the account may or
      // may not exist. Signing in with the same details settles it without ever
      // telling a brand-new person that their own new email is already taken.
      if (!isGatewayError(err)) throw err;
      try {
        data = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
      } catch {
        throw err;
      }
    }
    setInMemoryToken(data.token);
    setUser(data.user);
    setStatus('signed-in');
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setInMemoryToken(null);
      setUser(null);
      setStatus('signed-out');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: status === 'checking',
        status,
        providersStatus,
        refreshSession,
        retrySession,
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
