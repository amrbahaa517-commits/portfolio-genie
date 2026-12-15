import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Mail, MapPin, Phone } from 'lucide-react';
import { whatsappHref } from '../lib/whatsapp.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { translatePage } from '../lib/pageTranslate.ts';
import type { PortfolioData, ProfileData, ProjectItem, SkillItem } from '../types.ts';

interface CvPayload {
  portfolio: PortfolioData;
  profile: ProfileData;
  skills: SkillItem[];
  projects: ProjectItem[];
}

export function CvPage() {
  const { language, setLanguageTransient } = useLanguage();
  const isAr = language === 'ar';
  // Arabic content falls back to the primary text per field.
  const tr = (en?: string, ar?: string) => (isAr && ar && ar.trim() ? ar : (en ?? ''));
  const { slug = '' } = useParams();


  // The CV follows the language the visitor picked on the public page, including
  // the machine-translated ones.
  useEffect(() => {
    let saved = 'en';
    try {
      saved = localStorage.getItem('pg_portfolio_lang') || 'en';
    } catch {
      saved = 'en';
    }
    if (saved === 'ar') {
      setLanguageTransient('ar');
      return;
    }
    setLanguageTransient('en');
    if (saved === 'en' || !slug) return;
    const timer = setTimeout(() => {
      translatePage(saved, slug).catch(() => undefined);
    }, 900);
    return () => clearTimeout(timer);
  }, [slug, setLanguageTransient]);

  const [data, setData] = useState<CvPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/public/portfolio/' + encodeURIComponent(slug));
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || 'This CV is not available.');
        }
        const payload = (await res.json()) as CvPayload;
        if (active) setData(payload);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'This CV is not available.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading CV...</div>;
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
        <p>{error || 'This CV is not available.'}</p>
        <Link to="/" className="text-blue-600 font-semibold">Back to PortfolioGenie</Link>
      </div>
    );
  }

  const { profile, skills, projects, portfolio } = data;
  const accent = portfolio.theme?.primaryColor || '#2563EB';
  const links = profile.socialLinks || { github: '', linkedin: '', x: '', website: '' };
  const experience = profile.experience || [];
  const education = profile.education || [];
  const certifications = profile.certifications || [];

  const skillGroups = skills.reduce<Record<string, string[]>>((groups, skill) => {
    const key = skill.category || 'Skills';
    groups[key] = groups[key] || [];
    groups[key].push(skill.name);
    return groups;
  }, {});

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-8 print:py-0">
      <div className="mx-auto max-w-[820px] px-4 print:px-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link to={'/p/' + slug} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4" /> Back to portfolio
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg text-white"
            style={{ backgroundColor: accent }}
          >
            <Download className="w-4 h-4" /> Download CV (PDF)
          </button>
        </div>

        <article className="bg-white text-slate-900 shadow-sm print:shadow-none px-10 py-10 print:px-8 print:py-8">
          <header className="border-b pb-5" style={{ borderColor: accent }}>
            <h1 className="text-3xl font-bold tracking-tight">{profile.fullName}</h1>
            {tr(profile.professionalTitle, profile.professionalTitleAr) && (
              <p className="mt-1 text-base font-medium" style={{ color: accent }}>{tr(profile.professionalTitle, profile.professionalTitleAr)}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
              {tr(profile.location, profile.locationAr) && (
                <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{tr(profile.location, profile.locationAr)}</span>
              )}
              {profile.email && (
                <span className="inline-flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{profile.email}</span>
              )}
              {profile.phone && (() => {
                const href = whatsappHref(profile.phone);
                const content = <><Phone className="w-3.5 h-3.5" />{profile.phone}</>;

                return href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={isAr ? `التواصل عبر واتساب على ${profile.phone}` : `Contact via WhatsApp at ${profile.phone}`}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    {content}
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1">{content}</span>
                );
              })()}
              {links.github && <span>{links.github.replace(/^https?:\/\//, '')}</span>}
              {links.linkedin && <span>{links.linkedin.replace(/^https?:\/\//, '')}</span>}
              {links.website && <span>{links.website.replace(/^https?:\/\//, '')}</span>}
            </div>
          </header>

          {tr(profile.aboutMe, profile.aboutMeAr) && (
            <section className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>{isAr ? 'نبذة' : 'Profile'}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700 whitespace-pre-line">{tr(profile.aboutMe, profile.aboutMeAr)}</p>
            </section>
          )}

          {experience.length > 0 && (
            <section className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>Experience</h2>
              <div className="mt-2 space-y-3">
                {experience.map((item) => (
                  <div key={item.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {tr(item.role, item.roleAr)}{tr(item.company, item.companyAr) ? ' - ' + tr(item.company, item.companyAr) : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        {[item.startDate, item.current ? 'Present' : item.endDate].filter(Boolean).join(' - ')}
                      </p>
                    </div>
                    {tr(item.description, item.descriptionAr) && (
                      <p className="mt-1 text-sm leading-relaxed text-slate-700 whitespace-pre-line">{tr(item.description, item.descriptionAr)}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {projects.length > 0 && (
            <section className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>Projects</h2>
              <div className="mt-2 space-y-3">
                {projects.map((project) => (
                  <div key={project.id}>
                    <p className="text-sm font-semibold text-slate-900">{tr(project.title, project.titleAr)}</p>
                    {project.technologies.length > 0 && (
                      <p className="text-xs text-slate-500">{project.technologies.join(' | ')}</p>
                    )}
                    {tr(project.description, project.descriptionAr) && (
                      <p className="mt-1 text-sm leading-relaxed text-slate-700">{tr(project.description, project.descriptionAr)}</p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[project.liveUrl, project.githubUrl].filter(Boolean).map((url) => url.replace(/^https?:\/\//, '')).join('  |  ')}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {education.length > 0 && (
            <section className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>Education</h2>
              <div className="mt-2 space-y-2">
                {education.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-baseline justify-between gap-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {tr(item.degree, item.degreeAr)}{tr(item.field, item.fieldAr) ? ', ' + tr(item.field, item.fieldAr) : ''}{item.institution ? ' - ' + item.institution : ''}
                    </p>
                    <p className="text-xs text-slate-500">{[item.startYear, item.endYear].filter(Boolean).join(' - ')}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {Object.keys(skillGroups).length > 0 && (
            <section className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>Skills</h2>
              <div className="mt-2 space-y-1">
                {Object.entries(skillGroups).map(([group, names]) => (
                  <p key={group} className="text-sm text-slate-700">
                    <span className="font-semibold text-slate-900">{group}: </span>
                    {names.join(', ')}
                  </p>
                ))}
              </div>
            </section>
          )}

          {certifications.length > 0 && (
            <section className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-widest" style={{ color: accent }}>Certifications</h2>
              <div className="mt-2 space-y-1">
                {certifications.map((cert) => (
                  <p key={cert.id} className="text-sm text-slate-700">
                    <span className="font-semibold text-slate-900">{tr(cert.name, cert.nameAr)}</span>
                    {tr(cert.issuer, cert.issuerAr) ? ' - ' + tr(cert.issuer, cert.issuerAr) : ''}
                    {cert.issueDate ? ' (' + cert.issueDate + ')' : ''}
                  </p>
                ))}
              </div>
            </section>
          )}
        </article>

        <p className="mt-4 mb-8 text-center text-xs text-slate-400 print:hidden">
          Generated by PortfolioGenie from the same details as the published portfolio.
        </p>
      </div>
    </div>
  );
}
