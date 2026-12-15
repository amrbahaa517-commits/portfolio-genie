import { useEffect, useState, type FormEvent } from 'react';
import { Check, ExternalLink, GitFork, Github, Import, Search, Star, Unlink } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { OAuthButton } from '../components/OAuthButtons.tsx';
import { apiRequest } from '../lib/api.ts';
import type { GitHubRepoItem } from '../types.ts';

interface GitHubStatus {
  repoIntegrationConnected: boolean;
  integrationUsername: string;
  loginGithubUsername: string;
  oauthConfigured: boolean;
}

export function GitHubIntegrationPage() {
  const [status, setStatus] = useState<GitHubStatus | null>(null);
  const [usernameQuery, setUsernameQuery] = useState('');
  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadStatusAndRepos = async () => {
    try {
      const st = await apiRequest<GitHubStatus>('/api/github/status');
      setStatus(st);
      if (st.repoIntegrationConnected || st.loginGithubUsername) {
        await fetchRepos(st.integrationUsername || st.loginGithubUsername || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check GitHub integration status.');
    }
  };

  useEffect(() => {
    loadStatusAndRepos();
  }, []);

  const fetchRepos = async (targetUsername?: string) => {
    setError('');
    setLoadingRepos(true);
    try {
      const qs = targetUsername ? `?username=${encodeURIComponent(targetUsername)}` : '';
      const res = await apiRequest<{ repos: GitHubRepoItem[] }>(`/api/github/repos${qs}`);
      setRepos(res.repos);
      setSelectedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch GitHub repositories.');
    } finally {
      setLoadingRepos(false);
    }
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!usernameQuery.trim()) return;
    await fetchRepos(usernameQuery.trim());
  };

  const handleDisconnect = async () => {
    setError('');
    try {
      await apiRequest('/api/github/disconnect', { method: 'POST' });
      await loadStatusAndRepos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect GitHub integration.');
    }
  };

  const toggleSelect = (repo: GitHubRepoItem) => {
    if (repo.alreadyImported) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(repo.id)) next.delete(repo.id);
      else next.add(repo.id);
      return next;
    });
  };

  const handleImportSelected = async () => {
    const chosen = repos.filter((r) => selectedIds.has(r.id));
    if (chosen.length === 0) return;
    setImporting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiRequest<{ count: number }>('/api/github/import', {
        method: 'POST',
        body: JSON.stringify({ repos: chosen }),
      });
      setSuccessMsg(`Imported ${res.count} repositories into your Projects Manager.`);
      setRepos((prev) =>
        prev.map((r) => (selectedIds.has(r.id) ? { ...r, alreadyImported: true } : r)),
      );
      setSelectedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import repositories.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <DashboardLayout title="GitHub Repository Import" breadcrumb="Dashboard / GitHub Integration">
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

      {/* Connection Card */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2.5">
            <Github className="w-5 h-5" />
            <h2 className="text-base font-semibold">GitHub Repository Connection</h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {status?.repoIntegrationConnected
              ? `Connected via OAuth as @${status.integrationUsername}. Independent from your sign-in method.`
              : 'Connect a GitHub account via OAuth or browse any public GitHub username below.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {status?.repoIntegrationConnected ? (
            <>
              <button
                type="button"
                onClick={() => fetchRepos()}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Refresh My Repos
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </>
          ) : (
            <div className="w-60">
              <OAuthButton
                provider="github"
                mode="repos"
                label="Connect GitHub Repos"
                onSuccess={loadStatusAndRepos}
                onError={setError}
              />
            </div>
          )}
        </div>
      </div>

      {/* Public Username Lookup + Bulk Import Bar */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <form onSubmit={handleLookup} className="flex items-center gap-2 w-full max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={usernameQuery}
              onChange={(e) => setUsernameQuery(e.target.value)}
              placeholder="Browse public GitHub username (e.g. vercel)"
              className="w-full pl-10 pr-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={loadingRepos}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Fetch Repos
          </button>
        </form>

        <button
          type="button"
          onClick={handleImportSelected}
          disabled={selectedIds.size === 0 || importing}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Import className="w-4 h-4" />
          <span>
            {importing ? 'Importing...' : `Import Selected (${selectedIds.size})`}
          </span>
        </button>
      </div>

      {loadingRepos ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
          ))}
        </div>
      ) : repos.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
          <p className="text-sm font-medium">No repositories loaded</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Connect GitHub via OAuth or enter any public GitHub username above to fetch repositories.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {repos.map((repo) => {
            const isSelected = selectedIds.has(repo.id);
            return (
              <div
                key={repo.id}
                onClick={() => toggleSelect(repo)}
                className={`p-5 rounded-xl border transition-colors ${
                  repo.alreadyImported
                    ? 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-75'
                    : isSelected
                      ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-500 cursor-pointer'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={repo.alreadyImported || isSelected}
                      disabled={repo.alreadyImported}
                      onChange={() => toggleSelect(repo)}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1 rounded border-slate-300"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold truncate">{repo.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {repo.alreadyImported ? 'Already in Portfolio' : repo.isFork ? 'Fork' : 'Source'}
                        {repo.language ? ` · ${repo.language}` : ''}
                      </p>
                    </div>
                  </div>
                  <a
                    href={repo.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                    aria-label={`Open ${repo.name} on GitHub`}
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>

                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {repo.description || 'No repository description provided.'}
                </p>

                <div className="mt-4 flex items-center gap-4 text-xs text-slate-500 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5" />
                    {repo.stars}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <GitFork className="w-3.5 h-3.5" />
                    {repo.forks}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
