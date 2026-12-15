import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { AuthCheckingScreen, SessionRetryScreen } from './AuthScreens.tsx';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading, status, retrySession } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthCheckingScreen />;
  }

  if (!user) {
    // The check never came back: the session is unknown, not gone. Sending the
    // person to the login page here is what made Back look like a sign-out.
    if (status === 'unreachable') {
      return <SessionRetryScreen onRetry={retrySession} />;
    }
    return (
      <Navigate
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    );
  }

  return <>{children}</>;
}
