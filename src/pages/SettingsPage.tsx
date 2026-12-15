import { useState, type FormEvent } from 'react';
import { Check, KeyRound, Link2, ShieldCheck, Unlink } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { OAuthButton } from '../components/OAuthButtons.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PublicUser } from '../types.ts';

export function SettingsPage() {
  const { user, refreshSession, setUser, providersStatus } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setSuccessMsg(user?.hasPassword ? 'Password updated successfully.' : 'Password added to your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleUnlink = async (provider: 'google' | 'github') => {
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiRequest<{ user: PublicUser }>(`/api/auth/provider/${provider}`, {
        method: 'DELETE',
      });
      setUser(res.user);
      setSuccessMsg(`Unlinked ${provider === 'google' ? 'Google' : 'GitHub'} from your account.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlink provider.');
    }
  };

  const handleLinkSuccess = async () => {
    await refreshSession();
    setSuccessMsg('Account provider linked successfully.');
  };

  const origin = window.location.origin;

  return (
    <DashboardLayout title="Account & Security Settings" breadcrumb="Dashboard / Settings">
      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="mb-6 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* Linked Login Providers */}
        <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-base font-semibold">Connected Sign-In Methods</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Link Google or GitHub securely to sign in with multiple providers.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Google */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">Google OAuth 2.0</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {user?.googleConnected
                    ? 'Connected to your PortfolioGenie account.'
                    : 'Not linked yet.'}
                </p>
              </div>
              {user?.googleConnected ? (
                <button
                  type="button"
                  onClick={() => handleUnlink('google')}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Unlink Google</span>
                </button>
              ) : (
                <OAuthButton
                  provider="google"
                  mode="link"
                  label="Link Google Account"
                  onSuccess={handleLinkSuccess}
                  onError={setError}
                />
              )}
            </div>

            {/* GitHub */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">GitHub OAuth</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {user?.githubConnected
                    ? `Connected as @${user.githubUsername || 'github-user'}.`
                    : 'Not linked yet.'}
                </p>
              </div>
              {user?.githubConnected ? (
                <button
                  type="button"
                  onClick={() => handleUnlink('github')}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Unlink GitHub</span>
                </button>
              ) : (
                <OAuthButton
                  provider="github"
                  mode="link"
                  label="Link GitHub Account"
                  onSuccess={handleLinkSuccess}
                  onError={setError}
                />
              )}
            </div>
          </div>
        </section>

        {/* Password Settings */}
        <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 mb-4">
            <KeyRound className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-base font-semibold">
                {user?.hasPassword ? 'Change Password' : 'Set Account Password'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user?.hasPassword
                  ? 'Update your email/password credentials.'
                  : 'You signed up with OAuth. Set a password if you also want to log in with email.'}
              </p>
            </div>
          </div>

          <form onSubmit={handlePasswordSubmit} className="max-w-md space-y-4">
            {user?.hasPassword && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                New Password (min. 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              {savingPassword ? 'Saving...' : user?.hasPassword ? 'Update Password' : 'Set Password'}
            </button>
          </form>
        </section>

        {/* OAuth Callback Reference */}
        <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold">OAuth Callback URLs & Runtime Environment</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Database Mode: <strong className="text-slate-900 dark:text-slate-100">{providersStatus.databaseMode === 'mongodb' ? 'MongoDB (Mongoose)' : 'Local Persistent Store'}</strong> ·
            Google OAuth: <strong className="text-slate-900 dark:text-slate-100">{providersStatus.googleConfigured ? 'Configured' : 'Needs Credentials'}</strong> ·
            GitHub OAuth: <strong className="text-slate-900 dark:text-slate-100">{providersStatus.githubConfigured ? 'Configured' : 'Needs Credentials'}</strong>
          </p>
          <div className="space-y-2 text-xs font-code bg-slate-50 dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <p>Google Redirect URI: {origin}/auth/google/callback</p>
            <p>GitHub Redirect URI: {origin}/auth/github/callback</p>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
