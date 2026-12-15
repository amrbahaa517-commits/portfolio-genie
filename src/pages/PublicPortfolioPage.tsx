import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileDown, Languages } from 'lucide-react';
import { PortfolioRenderer } from '../components/PortfolioRenderer.tsx';
import { demoFor } from '../lib/templateDemos.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { translatePage, watchPage, stopWatching } from '../lib/pageTranslate.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem } from '../types.ts';

interface PublicPortfolioPayload {
  portfolio: PortfolioData & { language?: 'en' | 'ar' };
  profile: ProfileData;
  skills: SkillItem[];
  projects: ProjectItem[];
}

export function PublicPortfolioPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language, isRtl, setLanguageTransient } = useLanguage();
  const [viewLang, setViewLang] = useState<string>(() => {
    try {
      const stored = localStorage.getItem('pg_portfolio_lang') || 'en';
      // Only the two languages the portfolio really speaks open today; the
      // machine-translated ones are marked "coming soon" in the picker.
      return stored === 'ar' || stored === 'en' ? stored : 'en';
    } catch {
      return 'en';
    }
  });
  const [translating, setTranslating] = useState(false);



  // Arabic is authored by the owner, so it is never machine translated.
  // Every other language rides on the translation endpoint and is labelled as such.
  const isMachine = viewLang !== 'en' && viewLang !== 'ar';

  const [data, setData] = useState<PublicPortfolioPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('pg_portfolio_lang', viewLang);
    } catch {
      // Ignore storage restrictions
    }
    if (viewLang === 'ar') {
      stopWatching();
      setLanguageTransient('ar');
      return;
    }
    // Only the machine-translation path needs the English base. Leaving the app language alone
    // for plain English keeps an Arabic app from being switched to English by a preview visit.
    if (isMachine) setLanguageTransient('en');
    if (!isMachine || !data) {
      stopWatching();
      return;
    }
    // No dictionary for this language: translate the rendered page once, then
    // keep watching so content that appears later is translated too.
    setTranslating(true);
    const timer = setTimeout(() => {
      translatePage(viewLang, slug)
        .catch(() => undefined)
        .finally(() => setTranslating(false));
      watchPage(viewLang, slug);
    }, 800);
    return () => {
      clearTimeout(timer);
      stopWatching();
    };
  }, [viewLang, isMachine, data, setLanguageTransient]);

  // Read-only template preview. ?template=<id> renders that template with its own
  // fictional demo content; adding &own=1 renders the owner's real data instead.
  // Nothing here writes anything: the override only changes what this page paints.
  const [searchParams, setSearchParams] = useSearchParams();
  const previewKey = searchParams.get('template') || '';
  const previewOwnData = searchParams.get('own') === '1';
  // The bar and the placeholder copy follow the page's own language: the app UI
  // language when Arabic, or the visitor's chosen portfolio language.
  const previewBarAr = language === 'ar' || viewLang === 'ar';
  const previewContentAr = viewLang === 'ar';
  const previewDemo = demoFor(previewKey, previewBarAr);

  const viewData = previewDemo
    ? previewOwnData && data
      ? {
          ...data,
          portfolio: {
            ...data.portfolio,
            templateId: previewKey as PortfolioData['templateId'],
            theme: { ...data.portfolio.theme, backgroundMode: previewDemo.mode, fontPairing: previewDemo.font },
          },
        }
      : previewDemo.payload
    : data;

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiRequest<PublicPortfolioPayload>(
      `/api/public/portfolio/${encodeURIComponent(slug)}${previewDemo ? '?preview=1' : ''}`
    )
      .then((res) => {
        setData(res);
        // A portfolio opens in the language it was saved in.
        const savedLanguage = res.portfolio?.language;
        if (savedLanguage === 'ar' || savedLanguage === 'en') {
          setViewLang(savedLanguage);
        }
        if (res.portfolio.seo?.title) {
          document.title = res.portfolio.seo.title;
        } else if (res.profile?.fullName) {
          document.title = `${res.profile.fullName} — Portfolio`;
        }
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc && res.portfolio.seo?.description) {
          metaDesc.setAttribute('content', res.portfolio.seo.description);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Portfolio unavailable.');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(user ? '/dashboard' : '/');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        {language === 'ar' ? 'جاري تحميل البورتفوليو...' : 'Loading portfolio...'}
      </div>
    );
  }

  if (error || !data || !data.profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
          <h1 className="font-display text-xl font-bold">
            {language === 'ar' ? 'البورتفوليو غير متاح' : 'Portfolio Not Available'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {error || 'This developer portfolio is either unpublished or does not exist.'}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              <span>{language === 'ar' ? 'رجوع' : 'Back'}</span>
            </button>
            <Link
              to="/"
              className="inline-block px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {language === 'ar' ? 'الصفحة الرئيسية' : 'Back to Home'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Compact Public Utility Bar with Back & Language Switch */}
      <div className="sticky top-0 z-40 px-4 sm:px-6 py-2.5 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            <span>{language === 'ar' ? 'رجوع' : 'Back'}</span>
          </button>
          <Link
            to={user ? '/dashboard' : '/'}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            {user
              ? language === 'ar'
                ? 'لوحة التحكم'
                : 'Dashboard'
              : 'PortfolioGenie'}
          </Link>
        </div>

        <div className="flex items-center gap-2 ms-auto min-w-0">
          <a
            href={`/print/${encodeURIComponent(data.portfolio.slug)}?auto=1&lang=${viewLang === 'ar' ? 'ar' : 'en'}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{language === 'ar' ? 'تحميل PDF' : 'PDF'}</span>
          </a>
          {isMachine && (
            <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400">
              {translating ? 'Translating...' : 'Machine translation'}
            </span>
          )}
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
            <Languages className="w-3.5 h-3.5" />
            <select
              value={viewLang}
              onChange={(event) => {
                const next = event.target.value;
                setViewLang(next);
                const slugNow = data?.portfolio?.slug;
                if (user && slugNow && (next === 'ar' || next === 'en')) {
                  // The owner's choice is kept with the portfolio, not with this browser.
                  apiRequest('/api/saved-portfolios/language', {
                    method: 'PUT',
                    body: JSON.stringify({ slug: slugNow, language: next }),
                  }).catch(() => undefined);
                }
              }}
              className="bg-transparent text-xs font-semibold cursor-pointer outline-none max-w-[8.5rem]"
              aria-label="Portfolio language"
            >
              <option value="en">English</option>
              <option value="ar">العربية</option>
              <option value="fr" disabled>
                Français · {language === 'ar' ? 'قريباً' : 'coming soon'}
              </option>
              <option value="de" disabled>
                Deutsch · {language === 'ar' ? 'قريباً' : 'coming soon'}
              </option>
              <option value="es" disabled>
                Español · {language === 'ar' ? 'قريباً' : 'coming soon'}
              </option>
              <option value="tr" disabled>
                Türkçe · {language === 'ar' ? 'قريباً' : 'coming soon'}
              </option>
              <option value="ru" disabled>
                Русский · {language === 'ar' ? 'قريباً' : 'coming soon'}
              </option>
            </select>
          </label>
        </div>
      </div>

      {previewDemo && (
        <div className="px-4 sm:px-6 py-2 bg-amber-100 text-amber-900 border-b border-amber-300 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] sm:text-xs font-semibold">
          <span className="min-w-0 leading-snug">
            {previewOwnData
              ? previewBarAr
                ? 'معاينة قالب — بياناتك، ولا يتم حفظ أي تغيير'
                : 'Template preview — your data, nothing is saved'
              : previewBarAr
                ? 'معاينة قالب — بيانات تجريبية'
                : 'Template preview — demo data'}
          </span>
          <span className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (previewOwnData) {
                  next.delete('own');
                } else {
                  next.set('own', '1');
                }
                setSearchParams(next, { replace: true });
              }}
              className="underline cursor-pointer"
            >
              {previewOwnData
                ? previewBarAr
                  ? 'اعرض البيانات التجريبية'
                  : 'See demo data'
                : previewBarAr
                  ? 'اعرضها ببياناتي'
                  : 'See it with my data'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete('template');
                next.delete('own');
                setSearchParams(next, { replace: true });
              }}
              className="underline cursor-pointer"
            >
              {previewBarAr ? 'إغلاق' : 'Close'}
            </button>
          </span>
        </div>
      )}

      <div className="flex-1">
        {viewData && (
          <PortfolioRenderer
            portfolio={viewData.portfolio}
            profile={viewData.profile}
            skills={viewData.skills}
            projects={viewData.projects}
            languageOverride={previewContentAr ? 'ar' : 'en'}
          />
        )}
      </div>
      <footer className="border-t border-slate-200 dark:border-slate-800 py-4 text-center text-[11px] text-slate-400 dark:text-slate-500">
        {language === 'ar'
          ? '© 2026 Amr Bahaa Hamouda. جميع الحقوق محفوظة.'
          : '© 2026 Amr Bahaa Hamouda. All rights reserved.'}
      </footer>
    </div>
  );
}




