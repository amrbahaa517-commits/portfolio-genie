import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Eye,
  FolderGit2,
  Github,
  Globe,
  Palette,
  UserCircle,
  Wand2,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem } from '../types.ts';

export function DashboardOverviewPage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingPublish, setTogglingPublish] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [pRes, sRes, prRes, pfRes] = await Promise.all([
          apiRequest<{ profile: ProfileData }>('/api/profile'),
          apiRequest<{ skills: SkillItem[] }>('/api/skills'),
          apiRequest<{ projects: ProjectItem[] }>('/api/projects'),
          apiRequest<{ portfolio: PortfolioData }>('/api/portfolio'),
        ]);
        if (!active) return;
        setProfile(pRes.profile);
        setSkills(sRes.skills);
        setProjects(prRes.projects);
        setPortfolio(pfRes.portfolio);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load workspace.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleTogglePublish = async () => {
    if (!portfolio) return;
    setTogglingPublish(true);
    setError('');
    try {
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({ isPublished: !portfolio.isPublished }),
      });
      setPortfolio(res.portfolio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update publish status.');
    } finally {
      setTogglingPublish(false);
    }
  };

  const publicUrl = portfolio ? `${window.location.origin}/p/${portfolio.slug}` : '';

  const handleCopyUrl = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const checklist = [
    {
      label: 'Complete your developer profile & bio',
      done: Boolean(profile?.fullName && profile?.professionalTitle && profile?.aboutMe),
      to: '/dashboard/profile',
    },
    {
      label: 'Add at least 3 technical skills',
      done: skills.length >= 3,
      to: '/dashboard/skills',
    },
    {
      label: 'Add or import at least 1 project',
      done: projects.length >= 1,
      to: '/dashboard/projects',
    },
    {
      label: 'Publish your public portfolio URL',
      done: Boolean(portfolio?.isPublished),
      to: '/dashboard/customize',
    },
  ];

  return (
    <DashboardLayout
      title="Workspace Overview"
      breadcrumb="Dashboard"
      actions={
        portfolio && (
          <div className="flex items-center gap-2.5">
            <Link
              to="/dashboard/preview"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </Link>
            <button
              type="button"
              onClick={handleTogglePublish}
              disabled={togglingPublish}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                portfolio.isPublished
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {togglingPublish
                ? 'Updating...'
                : portfolio.isPublished
                  ? 'Published · Unpublish'
                  : 'Publish Portfolio'}
            </button>
          </div>
        )
      }
    >
      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Stats Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Visibility Status</p>
              <p className="text-lg font-semibold mt-1">
                {portfolio?.isPublished ? 'Published Live' : 'Draft Mode'}
              </p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Projects Listed</p>
              <p className="text-lg font-semibold mt-1 tabular-nums">{projects.length}</p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Skills Catalogued</p>
              <p className="text-lg font-semibold mt-1 tabular-nums">{skills.length}</p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Public Views</p>
              <p className="text-lg font-semibold mt-1 tabular-nums">{portfolio?.views ?? 0}</p>
            </div>
          </div>

          {/* Primary portfolio builder CTA */}
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                <Wand2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Generate Portfolio from Photo, CV &amp; Account</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Upload your portrait and CV (PDF, TXT, or image). PortfolioGenie combines them with your account &amp; GitHub data to build your entire portfolio automatically.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/generate"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shrink-0 whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Generate Portfolio</span>
            </Link>
          </div>

          {/* Public Link Banner */}
          {portfolio && (
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Globe className="w-3.5 h-3.5 text-blue-600" />
                  <span>Public Portfolio Endpoint · Template: {portfolio.templateId}</span>
                </div>
                <p className="mt-1 text-sm font-medium truncate font-code">{publicUrl}</p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
                {portfolio.isPublished ? (
                  <Link
                    to={`/p/${portfolio.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:opacity-90"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Live Page</span>
                  </Link>
                ) : (
                  <Link
                    to="/dashboard/preview"
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:opacity-90"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Draft</span>
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Launch Checklist */}
            <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold">Portfolio Readiness</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Complete these essentials before sharing your portfolio URL.
              </p>
              <div className="mt-5 space-y-3">
                {checklist.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className={`text-sm truncate ${item.done ? 'line-through text-slate-400' : ''}`}>
                        {item.label}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link
                to="/dashboard/profile"
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 transition-colors"
              >
                <UserCircle className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-semibold mt-3">Edit Profile & Experience</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Update bio, title, contact details, education, and work history.
                </p>
              </Link>

              <Link
import { Link } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Circle,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FolderGit2,
  Github,
  Globe,
  Palette,
  UserCircle,
  Wand2,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem } from '../types.ts';

export function DashboardOverviewPage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingPublish, setTogglingPublish] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [pRes, sRes, prRes, pfRes] = await Promise.all([
          apiRequest<{ profile: ProfileData }>('/api/profile'),
          apiRequest<{ skills: SkillItem[] }>('/api/skills'),
          apiRequest<{ projects: ProjectItem[] }>('/api/projects'),
          apiRequest<{ portfolio: PortfolioData }>('/api/portfolio'),
        ]);
        if (!active) return;
        setProfile(pRes.profile);
        setSkills(sRes.skills);
        setProjects(prRes.projects);
        setPortfolio(pfRes.portfolio);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load workspace.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleTogglePublish = async () => {
    if (!portfolio) return;
    setTogglingPublish(true);
    setError('');
    try {
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({ isPublished: !portfolio.isPublished }),
      });
      setPortfolio(res.portfolio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update publish status.');
    } finally {
      setTogglingPublish(false);
    }
  };

  const publicUrl = portfolio ? `${window.location.origin}/p/${portfolio.slug}` : '';

  const handleCopyUrl = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const checklist = [
    {
      label: 'Complete your developer profile & bio',
      done: Boolean(profile?.fullName && profile?.professionalTitle && profile?.aboutMe),
      to: '/dashboard/profile',
    },
    {
      label: 'Add at least 3 technical skills',
      done: skills.length >= 3,
      to: '/dashboard/skills',
    },
    {
      label: 'Add or import at least 1 project',
      done: projects.length >= 1,
      to: '/dashboard/projects',
    },
    {
      label: 'Publish your public portfolio URL',
      done: Boolean(portfolio?.isPublished),
      to: '/dashboard/customize',
    },
  ];

  const formatCount = (value: number) => new Intl.NumberFormat('en-US').format(value);
  const isPublished = Boolean(portfolio?.isPublished);
  const stats = [
    {
      label: 'Visibility Status',
      value: isPublished ? 'Published Live' : 'Draft Mode',
      icon: Globe,
      valueClass: isPublished ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400',
      dotClass: isPublished ? 'bg-emerald-500' : 'bg-amber-500',
    },
    {
      label: 'Projects Listed',
      value: formatCount(projects.length),
      icon: FolderGit2,
      valueClass: 'text-slate-900 dark:text-slate-50',
      dotClass: '',
    },
    {
      label: 'Skills Catalogued',
      value: formatCount(skills.length),
      icon: Code2,
      valueClass: 'text-slate-900 dark:text-slate-50',
      dotClass: '',
    },
    {
      label: 'Public Views',
      value: formatCount(portfolio?.views ?? 0),
      icon: Eye,
      valueClass: 'text-slate-900 dark:text-slate-50',
      dotClass: '',
    },
  ];

  return (
    <DashboardLayout
      title="Workspace Overview"
      breadcrumb="Dashboard"
      actions={
        portfolio && (
          <div className="flex items-center gap-2.5">
            <Link
              to="/dashboard/preview"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </Link>
            <button
              type="button"
              onClick={handleTogglePublish}
              disabled={togglingPublish}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                portfolio.isPublished
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {togglingPublish
                ? 'Updating...'
                : portfolio.isPublished
                  ? 'Published · Unpublish'
                  : 'Publish Portfolio'}
            </button>
          </div>
        )
      }
    >
      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-[76px] rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Stats Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {stat.label}
                    </p>
                    <Icon className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                  </div>
                  <p className={`mt-2 flex items-center gap-1.5 min-w-0 text-lg sm:text-xl font-semibold tabular-nums ${stat.valueClass}`}>
                    {stat.dotClass && (
                      <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${stat.dotClass}`} />
                    )}
                    <span className="truncate">{stat.value}</span>
                  </p>
                </div>
              );
            })}
          </div>

          {/* Primary portfolio builder CTA */}
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                <Wand2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Generate Portfolio from Photo, CV &amp; Account</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Upload your portrait and CV (PDF, TXT, or image). PortfolioGenie combines them with your account &amp; GitHub data to build your entire portfolio automatically.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/generate"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shrink-0 whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Generate Portfolio</span>
            </Link>
          </div>

          {/* Public Link Banner */}
          {portfolio && (
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Globe className="w-3.5 h-3.5 text-blue-600" />
                  <span>Public Portfolio Endpoint · Template: {portfolio.templateId}</span>
                </div>
                <p className="mt-1 text-sm font-medium truncate font-code">{publicUrl}</p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
                {portfolio.isPublished ? (
                  <Link
                    to={`/p/${portfolio.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:opacity-90"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Live Page</span>
                  </Link>
                ) : (
                  <Link
                    to="/dashboard/preview"
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:opacity-90"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Draft</span>
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Launch Checklist */}
            <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold">Portfolio Readiness</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Complete these essentials before sharing your portfolio URL.
              </p>
              <div className="mt-5 space-y-3">
                {checklist.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className={`text-sm truncate ${item.done ? 'line-through text-slate-400' : ''}`}>
                        {item.label}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link
                to="/dashboard/profile"
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 transition-colors"
              >
                <UserCircle className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-semibold mt-3">Edit Profile & Experience</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Update bio, title, contact details, education, and work history.
                </p>
              </Link>

              <Link
                to="/dashboard/github"
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 transition-colors"
              >
                <Github className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-semibold mt-3">Import GitHub Repositories</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Pull public repositories from GitHub and feature them in your portfolio.
                </p>
              </Link>

              <Link
                to="/dashboard/ai"
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 transition-colors"
              >
                <Bot className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-semibold mt-3">Writing Assistant</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Generate About Me bios, project summaries, skill ideas, and SEO metadata.
                </p>
              </Link>

              <Link
                to="/dashboard/customize"
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 transition-colors"
              >
                <Palette className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-semibold mt-3">Customize & Publish</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Choose colors, fonts, active sections, and your custom portfolio slug.
                </p>
              </Link>

              <Link
                to="/dashboard/projects"
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 transition-colors sm:col-span-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <FolderGit2 className="w-5 h-5 text-blue-600" />
                    <div>
                      <h3 className="text-sm font-semibold">Manage Projects & Skills</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Organize featured projects, screenshots, live links, and technical stacks.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-blue-600">Open →</span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
            }
