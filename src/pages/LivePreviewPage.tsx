import { useEffect, useState } from 'react';
import { ExternalLink, Monitor, Smartphone, Tablet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { PortfolioRenderer } from '../components/PortfolioRenderer.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem } from '../types.ts';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';

export function LivePreviewPage() {
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ portfolio: PortfolioData }>('/api/portfolio'),
      apiRequest<{ profile: ProfileData }>('/api/profile'),
      apiRequest<{ skills: SkillItem[] }>('/api/skills'),
      apiRequest<{ projects: ProjectItem[] }>('/api/projects'),
    ])
      .then(([pfRes, pRes, sRes, prRes]) => {
        if (!active) return;
        setPortfolio(pfRes.portfolio);
        setProfile(pRes.profile);
        setSkills(sRes.skills);
        setProjects(prRes.projects);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load preview.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const togglePublish = async () => {
    if (!portfolio) return;
    setPublishing(true);
    setError('');
    try {
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({ isPublished: !portfolio.isPublished }),
      });
      setPortfolio(res.portfolio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update publish status.');
    } finally {
      setPublishing(false);
    }
  };

  const widthClass =
    viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'max-w-full';

  return (
    <DashboardLayout
      title="Live Portfolio Preview"
      breadcrumb="Dashboard / Live Preview"
      actions={
        portfolio && (
          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                aria-label="Desktop viewport"
                className={`p-1.5 rounded-md cursor-pointer ${viewport === 'desktop' ? 'bg-white dark:bg-slate-800 shadow-xs' : 'text-slate-500'}`}
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('tablet')}
                aria-label="Tablet viewport"
                className={`p-1.5 rounded-md cursor-pointer ${viewport === 'tablet' ? 'bg-white dark:bg-slate-800 shadow-xs' : 'text-slate-500'}`}
              >
                <Tablet className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                aria-label="Mobile viewport"
                className={`p-1.5 rounded-md cursor-pointer ${viewport === 'mobile' ? 'bg-white dark:bg-slate-800 shadow-xs' : 'text-slate-500'}`}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={togglePublish}
              disabled={publishing}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg text-white cursor-pointer whitespace-nowrap ${
                portfolio.isPublished ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {publishing ? 'Updating...' : portfolio.isPublished ? 'Published' : 'Publish Now'}
            </button>

            {portfolio.isPublished && (
              <Link
                to={`/p/${portfolio.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open</span>
              </Link>
            )}
          </div>
        )
      }
    >
      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {loading || !portfolio || !profile ? (
        <div className="h-[600px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
      ) : (
        <div className="flex justify-center items-start">
          <div className={`w-full ${widthClass} rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-hidden transition-all`}>
            <PortfolioRenderer
              portfolio={portfolio}
              profile={profile}
              skills={skills}
              projects={projects}
              languageOverride={
                (portfolio as PortfolioData & { language?: 'en' | 'ar' })?.language === 'ar' ? 'ar' : 'en'
              }
            />
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

