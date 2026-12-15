import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { FileDown, Languages } from 'lucide-react';
import { PortfolioRenderer } from '../components/PortfolioRenderer.tsx';
import { apiRequest } from '../lib/api.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem } from '../types.ts';

/**
 * Print / PDF view of a published portfolio, or of one project inside it.
 *
 * The sheet is the real portfolio page: the same PortfolioRenderer, the same
 * template, theme, fonts, spacing and cards. Only the paper rules change, so a
 * downloaded PDF reads as the site itself printed to A4 instead of a separate
 * plain document. The browser turns the page into a PDF (print dialog's
 * "Save as PDF"), which keeps Arabic shaping, RTL text, selectable text and
 * clickable links exactly as the browser renders them, with no extra libraries.
 *
 *   /print/:slug                    the whole portfolio
 *   /print/:slug?project=<id>       one project, shown inside the same page
 *   /print/:slug?lang=ar|en         force the sheet language
 *   /print/:slug?auto=0             open without asking the browser to print
 */

interface PrintPayload {
  portfolio: PortfolioData & { language?: 'en' | 'ar' };
  profile: ProfileData;
  skills: SkillItem[];
  projects: ProjectItem[];
}

const CSS = `
  .pgp-root { min-height: 100vh; background: #05070d; }

  .pgp-bar {
    position: sticky; top: 0; z-index: 60;
    display: flex; align-items: center; justify-content: space-between;
    gap: 10px 16px; flex-wrap: wrap;
    padding: 9px 14px;
    background: #0b1220;
    border-bottom: 1px solid #1e293b;
    color: #e2e8f0;
    font-family: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  .pgp-bar-hint { font-size: 12px; line-height: 1.45; color: #94a3b8; min-width: 0; }
  .pgp-bar-hint b { color: #e2e8f0; font-weight: 600; }
  .pgp-bar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .pgp-btn {
    display: inline-flex; align-items: center; gap: 6px;
    font: inherit; font-size: 12.5px; font-weight: 600;
    text-decoration: none; cursor: pointer;
    padding: 7px 12px; border-radius: 8px;
    border: 1px solid #334155; background: #0f172a; color: #e2e8f0;
  }
  .pgp-btn:hover { background: #1e293b; }
  .pgp-btn-primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }
  .pgp-btn-primary:hover { background: #1d4ed8; }

  .pgp-stage { display: flex; justify-content: center; padding: 18px 8px 48px; }
  .pgp-sheet {
    width: 210mm; max-width: 100%;
    overflow: hidden;
    box-shadow: 0 26px 70px rgba(0, 0, 0, 0.55);
  }

  .pgp-state {
    min-height: 60vh; display: flex; align-items: center; justify-content: center;
    padding: 40px 20px; color: #cbd5e1; text-align: center;
    font-family: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }
  .pgp-state-inner { max-width: 420px; }
  .pgp-state h1 { font-size: 18px; margin: 0 0 8px; color: #f1f5f9; }
  .pgp-state p { font-size: 13.5px; line-height: 1.6; margin: 0 0 16px; color: #94a3b8; }

  @page { size: A4; margin: 0; }

  @media print {
    html, body { background: var(--pgp-page-bg, #0a0a0a) !important; }
    .pgp-root { background: transparent !important; }
    .pgp-bar { display: none !important; }
    .pgp-stage { display: block !important; padding: 0 !important; }
    .pgp-sheet {
      width: auto !important; max-width: none !important;
      margin: 0 !important; box-shadow: none !important; overflow: visible !important;
    }

    /* The dark theme is paint, not ink: force every background through. */
    .pgp-sheet, .pgp-sheet * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    /* Scroll-reveal elements never animate during a print pass; show them all. */
    .pgp-sheet * {
      opacity: 1 !important;
      transform: none !important;
      animation: none !important;
      transition: none !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
    }

    /* Chrome-only affordances that mean nothing on paper. */
    .pgp-sheet .fixed { display: none !important; }
    .pgp-sheet a[href*="/print/"] { display: none !important; }

    /* Paper gutters, while the page keeps the site's full-bleed background. */
    .pgp-sheet header > div,
    .pgp-sheet main,
    .pgp-sheet footer > div {
      padding-left: 12mm !important;
      padding-right: 12mm !important;
      max-width: none !important;
    }
    .pgp-sheet main { padding-top: 2mm !important; }

    /* Keep the owner's whole name on the sheet instead of an ellipsis. */
    .pgp-sheet header span.truncate {
      overflow: visible !important;
      text-overflow: clip !important;
      white-space: nowrap !important;
      font-size: 13.5px !important;
    }
    .pgp-sheet header nav { gap: 14px !important; }

    /* Break between blocks, never inside one. */
    .pgp-sheet h1, .pgp-sheet h2, .pgp-sheet h3 { break-after: avoid; page-break-after: avoid; }
    .pgp-sheet #projects > div:last-child > *,
    .pgp-sheet #skills > div:last-child > *,
    .pgp-sheet #experience > div:last-child > *,
    .pgp-sheet #education > div:last-child > *,
    .pgp-sheet #certifications article,
    .pgp-sheet #about > div > *,
    .pgp-sheet #contact > div {
      break-inside: avoid; page-break-inside: avoid;
    }

    /* A lone project fills the row instead of sitting in half a grid, and the
       sheet keeps the card, the contact block and the footer on one page. */
    .pgp-single .pgp-sheet #projects > div:last-child > * { grid-column: 1 / -1; }
    .pgp-single .pgp-sheet #projects { padding-top: 8mm !important; padding-bottom: 8mm !important; }
    .pgp-single .pgp-sheet #projects > div:last-child > * > div:first-child {
      aspect-ratio: auto !important;
      height: 60mm !important;
    }
  }
`;

function pageBg(portfolio: PortfolioData): string {
  const dark = portfolio.theme?.backgroundMode === 'dark';
  const template = portfolio.templateId || 'editorial';
  if (dark) {
    if (template === 'obsidian') return '#0a0a0a';
    if (template === 'terminal') return '#000000';
    if (template === 'aurora') return '#1e1b4b';
    return '#020617';
  }
  if (template === 'monograph') return '#fafaf9';
  if (template === 'slate') return '#f8fafc';
  if (template === 'gallery') return '#fafafa';
  if (template === 'bento') return '#f1f5f9';
  return '#ffffff';
}

export function PrintPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get('project') || '';
  const langParam = searchParams.get('lang');
  const auto = searchParams.get('auto') !== '0';

  const [data, setData] = useState<PrintPayload | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    apiRequest<PrintPayload>(`/api/public/portfolio/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (alive) setData(res);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : 'Portfolio unavailable.');
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const isAr = langParam === 'ar' ? true : langParam === 'en' ? false : data?.portfolio?.language === 'ar';
  const dark = data?.portfolio?.theme?.backgroundMode === 'dark';
  const bg = data ? pageBg(data.portfolio) : '#0a0a0a';

  // The sheet carries the portfolio's own theme, whatever theme the app is in.
  useEffect(() => {
    if (!data) return;
    const root = document.documentElement;
    const hadDark = root.classList.contains('dark');
    root.classList.toggle('dark', dark);
    const previousBody = document.body.style.background;
    const previousVar = root.style.getPropertyValue('--pgp-page-bg');
    document.body.style.background = bg;
    root.style.setProperty('--pgp-page-bg', bg);
    return () => {
      root.classList.toggle('dark', hadDark);
      document.body.style.background = previousBody;
      if (previousVar) root.style.setProperty('--pgp-page-bg', previousVar);
      else root.style.removeProperty('--pgp-page-bg');
    };
  }, [data, dark, bg]);

  useEffect(() => {
    if (!data) return;
    const owner = data.profile?.fullName || '';
    const project = projectId ? (data.projects || []).find((item) => item.id === projectId) : undefined;
    document.title = project
      ? `${project.title} — ${owner}`
      : `${owner} — ${isAr ? 'البورتفوليو' : 'Portfolio'}`;
    const robots = document.createElement('meta');
    robots.setAttribute('name', 'robots');
    robots.setAttribute('content', 'noindex,nofollow');
    document.head.appendChild(robots);
    return () => {
      document.head.removeChild(robots);
    };
  }, [data, projectId, isAr]);

  // Hand the sheet to the print dialog only once it is fully painted.
  useEffect(() => {
    if (!data) return;
    let alive = true;
    const sheet = sheetRef.current;
    const images = Array.from(sheet?.querySelectorAll<HTMLImageElement>('img') || []);
    const waits = images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          })
    );
    Promise.all(waits)
      .then(() => {
        const fonts = (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
        return fonts?.ready ?? Promise.resolve();
      })
      .then(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          })
      )
      .then(() => {
        if (alive) setReady(true);
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [data, projectId]);

  useEffect(() => {
    if (!ready || !auto) return;
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // The bar button stays available if the browser refuses.
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [ready, auto]);

  const rootStyle = { '--pgp-page-bg': bg } as CSSProperties;

  if (error) {
    return (
      <div className="pgp-root" style={rootStyle} data-no-translate="">
        <style>{CSS}</style>
        <div className="pgp-state">
          <div className="pgp-state-inner">
            <h1>{isAr ? 'البورتفوليو غير متاح' : 'Portfolio not available'}</h1>
            <p>{error}</p>
            <Link className="pgp-btn" to="/">
              {isAr ? 'الرئيسية' : 'Home'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="pgp-root" style={rootStyle} data-no-translate="">
        <style>{CSS}</style>
        <div className="pgp-state">
          <div className="pgp-state-inner">{isAr ? 'جاري التحضير...' : 'Preparing...'}</div>
        </div>
      </div>
    );
  }

  const { portfolio, profile, skills, projects } = data;
  const project = projectId ? (projects || []).find((item) => item.id === projectId) : undefined;
  const docLang = isAr ? 'ar' : 'en';
  const otherLang = isAr ? 'en' : 'ar';
  const langSwitchHref = `/print/${encodeURIComponent(slug || '')}${
    project ? `?project=${encodeURIComponent(project.id)}&` : '?'
  }lang=${otherLang}&auto=1`;

  const bar = (
    <div className="pgp-bar">
      <div className="pgp-bar-hint">
        {isAr ? (
          <>
            الصفحة دي هي البورتفوليو نفسه متظبط على مقاس A4. من نافذة الطباعة اختار{' '}
            <b>Save as PDF</b> — وشيل علامة الهيدر والفوتر.
          </>
        ) : (
          <>
            This is the portfolio itself, laid out for A4. In the print dialog choose{' '}
            <b>Save as PDF</b> and turn off headers and footers.
          </>
        )}
      </div>
      <div className="pgp-bar-actions">
        <button type="button" className="pgp-btn pgp-btn-primary" onClick={() => window.print()}>
          <FileDown className="w-3.5 h-3.5" />
          {isAr ? 'حفظ PDF' : 'Save as PDF'}
        </button>
        <a className="pgp-btn" href={langSwitchHref}>
          <Languages className="w-3.5 h-3.5" />
          {isAr ? 'English' : 'العربية'}
        </a>
        <Link className="pgp-btn" to={`/p/${portfolio.slug}`}>
          {isAr ? 'رجوع للبورتفوليو' : 'Back to portfolio'}
        </Link>
      </div>
    </div>
  );

  if (projectId && !project) {
    return (
      <div className="pgp-root" style={rootStyle} dir={isAr ? 'rtl' : 'ltr'} lang={docLang} data-no-translate="">
        <style>{CSS}</style>
        {bar}
        <div className="pgp-state">
          <div className="pgp-state-inner">
            <h1>{isAr ? 'المشروع غير موجود' : 'Project not found'}</h1>
            <p>
              {isAr
                ? 'المشروع المطلوب مش موجود في البورتفوليو ده.'
                : 'That project is not part of this portfolio.'}
            </p>
            <Link className="pgp-btn" to={`/print/${portfolio.slug}?auto=1&lang=${docLang}`}>
              {isAr ? 'تحميل البورتفوليو كامل' : 'Download the whole portfolio'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // One project keeps the page's real header, that project's card and the contact
  // block: the same page, trimmed to the project the visitor asked for, and short
  // enough to stay on one sheet.
  const sheetPortfolio: PortfolioData = project
    ? {
        ...portfolio,
        sections: {
          ...portfolio.sections,
          hero: false,
          about: false,
          skills: false,
          certifications: false,
          experience: false,
          education: false,
        },
      }
    : portfolio;
  const sheetProjects: ProjectItem[] = project ? [project] : projects;

  return (
    <div
      className={`pgp-root${project ? ' pgp-single' : ''}`}
      style={rootStyle}
      dir={isAr ? 'rtl' : 'ltr'}
      lang={docLang}
      data-no-translate=""
    >
      <style>{CSS}</style>
      {bar}
      <div className="pgp-stage">
        <div className="pgp-sheet" ref={sheetRef}>
          <PortfolioRenderer
            portfolio={sheetPortfolio}
            profile={profile}
            skills={skills}
            projects={sheetProjects}
            languageOverride={isAr ? 'ar' : 'en'}
          />
        </div>
      </div>
    </div>
  );
}
