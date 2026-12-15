import { useEffect, useState } from 'react';
import { Check, ExternalLink, Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { PortfolioRenderer } from '../components/PortfolioRenderer.tsx';
import { apiRequest } from '../lib/api.ts';
import type {
  FontPairingId,
  PortfolioData,
  PortfolioSections,
  ProfileData,
  ProjectItem,
  SkillItem,
  TemplateId,
} from '../types.ts';

const ACCENT_PRESETS = ['#2563EB', '#0F766E', '#4F46E5', '#B45309', '#DC2626', '#0F172A'];

const SECTION_LABELS: Array<{ key: keyof PortfolioSections; label: string }> = [
  { key: 'hero', label: 'Hero Introduction' },
  { key: 'about', label: 'About Me' },
  { key: 'skills', label: 'Technical Skills' },
  { key: 'projects', label: 'Selected Projects' },
  { key: 'experience', label: 'Work Experience' },
  { key: 'education', label: 'Education' },
  { key: 'certifications', label: 'Certifications' },
  { key: 'contact', label: 'Contact & CTA' },
];

export function PortfolioCustomizePage() {
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest<{ portfolio: PortfolioData }>('/api/portfolio'),
      apiRequest<{ profile: ProfileData }>('/api/profile'),
      apiRequest<{ skills: SkillItem[] }>('/api/skills'),
      apiRequest<{ projects: ProjectItem[] }>('/api/projects'),
    ])
      .then(([pfRes, pRes, sRes, prRes]) => {
        setPortfolio(pfRes.portfolio);
        setProfile(pRes.profile);
        setSkills(sRes.skills);
        setProjects(prRes.projects);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load customizer.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!portfolio) return;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify(portfolio),
      });
      setPortfolio(res.portfolio);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customization.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Portfolio Customization"
      breadcrumb="Dashboard / Customize"
      actions={
        portfolio && (
          <div className="flex items-center gap-2.5">
            {portfolio.isPublished && (
              <Link
                to={`/p/${portfolio.slug}`}
                target="_blank"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Public Link</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              {saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : saved ? 'Saved' : 'Save Changes'}</span>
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

      {loading || !portfolio || !profile ? (
        <div className="h-96 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Controls Panel */}
          <div className="xl:col-span-5 space-y-5">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="text-sm font-semibold">Publishing & URL</h2>

              <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <p className="text-sm font-medium">Publish Portfolio</p>
                  <p className="text-xs text-slate-500">Make your portfolio accessible at its public URL</p>
                </div>
                <input
                  type="checkbox"
                  checked={portfolio.isPublished}
                  onChange={(e) => setPortfolio({ ...portfolio, isPublished: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300"
                />
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Portfolio Slug (/p/{portfolio.slug})
                </label>
                <input
                  type="text"
                  value={portfolio.slug}
                  onChange={(e) => setPortfolio({ ...portfolio, slug: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm font-code rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="text-sm font-semibold">Template & Theme</h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Template
                  </label>
                  <select
                    value={portfolio.templateId}
                    onChange={(e) =>
                      setPortfolio({ ...portfolio, templateId: e.target.value as TemplateId })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="editorial">Swiss Editorial</option>
                    <option value="obsidian">Obsidian Systems</option>
                    <option value="bento">Asymmetric Bento</option>
                    <option value="monograph">Editorial Monograph</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Surface Mode
                  </label>
                  <select
                    value={portfolio.theme.backgroundMode}
                    onChange={(e) =>
                      setPortfolio({
                        ...portfolio,
                        theme: {
                          ...portfolio.theme,
                          backgroundMode: e.target.value as 'light' | 'dark',
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="light">Light Canvas</option>
                    <option value="dark">Dark Canvas</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Typography
                  </label>
                  <select
                    value={portfolio.theme.fontPairing}
                    onChange={(e) =>
                      setPortfolio({
                        ...portfolio,
                        theme: {
                          ...portfolio.theme,
                          fontPairing: e.target.value as FontPairingId,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="jakarta-dm">Jakarta Sans + DM Sans</option>
                    <option value="fraunces-dm">Fraunces Serif + DM Sans</option>
                    <option value="mono-jakarta">JetBrains Mono + Jakarta</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Spacing Density
                  </label>
                  <select
                    value={portfolio.theme.layoutDensity}
                    onChange={(e) =>
                      setPortfolio({
                        ...portfolio,
                        theme: {
                          ...portfolio.theme,
                          layoutDensity: e.target.value as 'comfortable' | 'compact',
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                  Accent Color
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {ACCENT_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        setPortfolio({
                          ...portfolio,
                          theme: { ...portfolio.theme, primaryColor: hex },
                        })
                      }
                      style={{ backgroundColor: hex }}
                      aria-label={`Select color ${hex}`}
                      className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                        portfolio.theme.primaryColor.toLowerCase() === hex.toLowerCase()
                          ? 'ring-2 ring-offset-2 ring-blue-600 scale-105'
                          : ''
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={portfolio.theme.primaryColor}
                    onChange={(e) =>
                      setPortfolio({
                        ...portfolio,
                        theme: { ...portfolio.theme, primaryColor: e.target.value },
                      })
                    }
                    className="w-8 h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    aria-label="Custom accent color"
                  />
                </div>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-semibold">Active Sections</h2>
              {SECTION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between py-1.5 text-sm cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={portfolio.sections[item.key]}
                    onChange={(e) =>
                      setPortfolio({
                        ...portfolio,
                        sections: { ...portfolio.sections, [item.key]: e.target.checked },
                      })
                    }
                    className="w-4 h-4 rounded border-slate-300"
                  />
                </label>
              ))}
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-semibold">SEO Metadata</h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Page Title
                </label>
                <input
                  type="text"
                  value={portfolio.seo.title}
                  onChange={(e) =>
                    setPortfolio({
                      ...portfolio,
                      seo: { ...portfolio.seo, title: e.target.value },
                    })
                  }
                  placeholder="Your Name — Software Engineer"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Meta Description
                </label>
                <textarea
                  rows={2}
                  value={portfolio.seo.description}
                  onChange={(e) =>
                    setPortfolio({
                      ...portfolio,
                      seo: { ...portfolio.seo, description: e.target.value },
                    })
                  }
                  placeholder="Concise summary for search engines..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={portfolio.seo.keywords.join(', ')}
                  onChange={(e) =>
                    setPortfolio({
                      ...portfolio,
                      seo: {
                        ...portfolio.seo,
                        keywords: e.target.value
                          .split(',')
                          .map((k) => k.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  placeholder="React, TypeScript, Node.js, MongoDB"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </div>

          {/* Instant Preview Frame */}
          <div className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center justify-between text-xs text-slate-500">
              <span>Instant Preview</span>
              <span className="font-code">/p/{portfolio.slug}</span>
            </div>
            <div className="max-h-[780px] overflow-y-auto">
              <PortfolioRenderer
                portfolio={portfolio}
                profile={profile}
                skills={skills}
                projects={projects}
              />
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
