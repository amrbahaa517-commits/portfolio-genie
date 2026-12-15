import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, Palette } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { PortfolioRenderer } from '../components/PortfolioRenderer.tsx';
import { demoFor } from '../lib/templateDemos.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PortfolioData, TemplateId } from '../types.ts';

const TEMPLATES: Array<{
  id: TemplateId;
  name: string;
  subtitle: string;
  description: string;
  image?: string;
  defaultMode: 'light' | 'dark';
  defaultFont: 'jakarta-dm' | 'fraunces-dm' | 'mono-jakarta';
}> = [
  {
    id: 'editorial',
    name: 'Swiss Editorial',
    subtitle: 'Clean White · Geometric Sans',
    description:
      'Crisp grid proportions, subtle hairline dividers, and balanced project cards designed for full-stack and product engineers.',
    image: '/src/assets/images/template_minimal_editorial_1797020703696.jpg',
    defaultMode: 'light',
    defaultFont: 'jakarta-dm',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Systems',
    subtitle: 'Dark Canvas · Monospace Accents',
    description:
      'High-contrast dark surface optimized for backend, DevOps, and systems engineers showcasing technical architectures.',
    image: '/src/assets/images/template_dark_engineer_1797020704967.jpg',
    defaultMode: 'dark',
    defaultFont: 'mono-jakarta',
  },
  {
    id: 'bento',
    name: 'Asymmetric Bento',
    subtitle: 'Dynamic Spans · Visual Showcase',
    description:
      'Highlights your flagship project across a wider 7-column anchor alongside complementary secondary cards.',
    image: '/src/assets/images/project_cloud_mesh_1797020703605.jpg',
    defaultMode: 'light',
    defaultFont: 'jakarta-dm',
  },
  {
    id: 'monograph',
    name: 'Editorial Monograph',
    subtitle: 'Warm Stone · Fraunces Serif',
    description:
      'Focused single-column reading measure pairing expressive Fraunces display headings with clean engineering case studies.',
    image: '/src/assets/images/project_analytics_ui_1797020704464.jpg',
    defaultMode: 'light',
    defaultFont: 'fraunces-dm',
  },
];

function TemplateThumb({ templateId }: { templateId: TemplateId }) {
  const { language } = useLanguage();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.34);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / 1280);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const demo = demoFor(templateId, language === 'ar');
  if (!demo) return <div className="h-56 bg-slate-100 dark:bg-slate-800" />;

  return (
    <div
      ref={boxRef}
      className="relative w-full h-56 overflow-hidden bg-white pointer-events-none select-none"
      aria-hidden="true"
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: 1280, transform: 'scale(' + scale + ')' }}>
        <PortfolioRenderer
          portfolio={demo.payload.portfolio}
          profile={demo.payload.profile}
          skills={demo.payload.skills}
          projects={demo.payload.projects}
        />
      </div>
    </div>
  );
}

export function PortfolioTemplatesPage() {
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [savingId, setSavingId] = useState<TemplateId | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ portfolio: PortfolioData }>('/api/portfolio')
      .then((res) => setPortfolio(res.portfolio))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load templates.'));
  }, []);

  const handleSelectTemplate = async (tpl: (typeof TEMPLATES)[number]) => {
    if (!portfolio) return;
    setSavingId(tpl.id);
    setError('');
    try {
      const res = await apiRequest<{ portfolio: PortfolioData }>('/api/portfolio', {
        method: 'PUT',
        body: JSON.stringify({
          templateId: tpl.id,
          theme: {
            ...portfolio.theme,
            backgroundMode: tpl.defaultMode,
            fontPairing: tpl.defaultFont,
          },
        }),
      });
      setPortfolio(res.portfolio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply template.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Portfolio Templates"
      breadcrumb="Dashboard / Templates"
      actions={
        <div className="flex items-center gap-2.5">
          <Link
            to="/dashboard/customize"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Customize</span>
          </Link>
          <Link
            to="/dashboard/preview"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Live Preview</span>
          </Link>
        </div>
      }
    >
      {error && (
        <div role="alert" className="mb-6 p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {TEMPLATES.map((tpl) => {
          const isActive = portfolio?.templateId === tpl.id;
          return (
            <div
              key={tpl.id}
              className={`rounded-2xl bg-white dark:bg-slate-900 border overflow-hidden flex flex-col ${
                isActive ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="border-b border-slate-200 dark:border-slate-800 overflow-hidden">
                <TemplateThumb templateId={tpl.id} />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{tpl.subtitle}</p>
                  <h2 className="font-display text-lg font-semibold mt-1">{tpl.name}</h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-500">
                    {isActive ? 'Currently Active' : 'Available'}
                  </span>
                  <div className="flex items-center gap-3">
                    {portfolio?.slug && (
                      <Link
                        to={`/p/${portfolio.slug}?template=${tpl.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </Link>
                    )}
                  <button
                    type="button"
                    disabled={savingId === tpl.id}
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 dark:bg-blue-600 text-white hover:opacity-90'
                    }`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5" />}
                    <span>
                      {savingId === tpl.id
                        ? 'Applying...'
                        : isActive
                          ? 'Selected'
                          : 'Use Template'}
                    </span>
                  </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </DashboardLayout>
  );
}
