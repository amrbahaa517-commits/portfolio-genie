import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, Eye, Layers, Loader2, Plus, Save, Trash2, Wand2 } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { apiRequest } from '../lib/api.ts';

interface SavedPortfolioSummary {
  id: string;
  name: string;
  slug: string;
  isPublished: boolean;
  templateId: string;
  language: 'en' | 'ar';
  updatedAt: string;
}

const TEMPLATE_LABELS: Record<string, string> = {
  editorial: 'Editorial',
  obsidian: 'Obsidian',
  bento: 'Bento',
  monograph: 'Monograph',
  aurora: 'Aurora',
  slate: 'Slate',
  terminal: 'Terminal',
  gallery: 'Gallery',
};

export function MyPortfoliosPage() {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const navigate = useNavigate();
  const [items, setItems] = useState<SavedPortfolioSummary[]>([]);
  const [activeSlug, setActiveSlug] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [savingId, setSavingId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    apiRequest<{ portfolios: SavedPortfolioSummary[]; activeSlug: string }>('/api/saved-portfolios')
      .then((data) => {
        if (!alive) return;
        setItems(data.portfolios || []);
        setActiveSlug(data.activeSlug || '');
      })
      .catch((err) => {
        if (!alive) return;
        setError(
          isAr
            ? 'تعذّر تحميل قائمة البورتفوليوّات. جرّب تحديث الصفحة.'
            : err instanceof Error
              ? err.message
              : 'Could not load your portfolios.',
        );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isAr]);

  const handleSave = async (id: string) => {
    setSavingId(id);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/saved-portfolios/${id}/save`, { method: 'POST' });
      setNotice(isAr ? 'تم حفظ التغييرات في البورتفوليو ده.' : 'Changes saved to this portfolio.');
    } catch {
      setError(isAr ? 'تعذّر حفظ التغييرات. جرّب تاني.' : 'Could not save the changes. Try again.');
    } finally {
      setSavingId('');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const question = isAr
      ? `تحذف "${name}" نهائياً؟ الرابط العام بتاعه هيقف عن العمل.`
      : `Delete "${name}" for good? Its public link will stop working.`;
    if (!window.confirm(question)) return;
    setDeletingId(id);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/saved-portfolios/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((item) => item.id !== id));
      setNotice(isAr ? 'تم حذف البورتفوليو.' : 'Portfolio deleted.');
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(
        isAr
          ? 'تعذّر حذف البورتفوليو. لو هو المفتوح دلوقتي، افتح غيره الأول وبعدين احذفه.'
          : message || 'Could not delete that portfolio. If it is the open one, open another first.',
      );
    } finally {
      setDeletingId('');
    }
  };

  const handleOpen = async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      await apiRequest(`/api/saved-portfolios/${id}/open`, { method: 'POST' });
      navigate('/dashboard/preview');
    } catch {
      setError(isAr ? 'تعذّر فتح البورتفوليو ده. جرّب تاني.' : 'Could not open that portfolio. Try again.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardLayout
      title={isAr ? 'بورتفوليوّاتي' : 'My Portfolios'}
      breadcrumb={isAr ? 'لوحة التحكم / بورتفوليوّاتي' : 'Dashboard / My Portfolios'}
    >
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">{isAr ? 'البورتفوليوّات المحفوظة' : 'Saved portfolios'}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isAr
                ? 'كل بورتفوليو محفوظ بتصميمه ومحتواه الخاص. افتح أي واحد فيهم وكمّل عليه، أو اعمل واحد جديد.'
                : 'Each saved portfolio keeps its own design and content. Open one to continue it, or make a new one.'}
            </p>
          </div>
          <Link
            to="/dashboard/generate"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            {isAr ? 'بورتفوليو جديد' : 'New portfolio'}
          </Link>
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            {isAr ? 'جاري التحميل...' : 'Loading...'}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
            <Layers className="w-8 h-8 mx-auto text-slate-400" />
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              {isAr ? 'لسه مفيش بورتفوليوّات محفوظة. ابدأ بواحد جديد.' : 'No saved portfolios yet. Start a new one.'}
            </p>
            <Link
              to="/dashboard/generate"
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
            >
              <Wand2 className="w-4 h-4" />
              {isAr ? 'أنشئ بورتفوليو' : 'Generate a portfolio'}
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => {
              const isActive = item.slug === activeSlug;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-5 bg-white dark:bg-slate-900 ${
                    isActive ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold truncate">{item.name}</h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                        /p/{item.slug}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                        item.isPublished
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {item.isPublished ? (isAr ? 'منشور' : 'Published') : isAr ? 'غير منشور' : 'Draft'}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? 'القالب: ' : 'Template: '}
                    {TEMPLATE_LABELS[item.templateId] || item.templateId}
                    {' · '}
                    {isAr
                      ? item.language === 'ar'
                        ? 'عربي'
                        : 'إنجليزي'
                      : item.language === 'ar'
                        ? 'Arabic'
                        : 'English'}
                    {isActive ? (isAr ? ' · المفتوح دلوقتي' : ' · open now') : ''}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {isActive && (
                      <button
                        type="button"
                        onClick={() => handleSave(item.id)}
                        disabled={savingId === item.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {savingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        {isAr ? 'حفظ التغييرات' : 'Save changes'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpen(item.id)}
                      disabled={busyId === item.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-60"
                    >
                      {busyId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                      {isAr ? 'افتح' : 'Open'}
                    </button>
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, item.name)}
                        disabled={deletingId === item.id}
                        aria-label={isAr ? 'احذف البورتفوليو' : 'Delete portfolio'}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        {isAr ? 'احذف' : 'Delete'}
                      </button>
                    )}
                    <a
                      href={`/p/${item.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {isAr ? 'الرابط العام' : 'Public page'}
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

