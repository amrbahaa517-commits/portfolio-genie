import { useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  Award,
  ExternalLink,
  FileDown,
  FileText,
  FolderGit2,
  Github,
  Globe,
  Mail,
  MapPin,
  Menu,
  Phone,
  Star,
  X,
} from 'lucide-react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
} from 'motion/react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { whatsappHref } from '../lib/whatsapp.ts';
import { SafeImage } from './SafeImage.tsx';
import type {
  CertificationItem,
  PortfolioData,
  ProfileData,
  ProjectItem,
  SkillItem,
  SkillLevel,
} from '../types.ts';

interface PortfolioRendererProps {
  portfolio: PortfolioData;
  profile: ProfileData;
  skills: SkillItem[];
  projects: ProjectItem[];
  /** Renders the body in this language instead of the app UI language (public preview switch). */
  languageOverride?: 'ar' | 'en';
}

function isImageAsset(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  return /\.(png|jpe?g|webp)(\?|#|$)/i.test(url);
}

function skillLevelRank(level: SkillLevel): number {
  switch (level) {
    case 'Expert':
      return 4;
    case 'Advanced':
      return 3;
    case 'Intermediate':
      return 2;
    case 'Beginner':
    default:
      return 1;
  }
}

function localizeSkillLevel(level: SkillLevel, isAr: boolean): string {
  if (!isAr) return level;
  switch (level) {
    case 'Expert':
      return 'خبير';
    case 'Advanced':
      return 'متقدم';
    case 'Intermediate':
      return 'متوسط';
    case 'Beginner':
    default:
      return 'مبتدئ';
  }
}

const ALL_CATEGORIES_KEY = '__ALL__';

export function PortfolioRenderer({
  portfolio,
  profile,
  skills,
  projects,
  languageOverride,
}: PortfolioRendererProps) {
  const { language } = useLanguage();
  // The page body follows the chosen view language, which can differ from the app UI language.
  const contentLanguage = languageOverride ?? language;
  const isAr = contentLanguage === 'ar';
  const isRtl = contentLanguage === 'ar';
  // Arabic content falls back to the primary text per field, so a half-translated
  // portfolio still reads cleanly instead of showing blanks.
  const tr = (en?: string, ar?: string) => (isAr && ar && ar.trim() ? ar : (en ?? ''));

  const animationStyle = portfolio.theme.animationStyle ?? 'subtle';
  const sectionMotion = useMemo(() => {
    switch (animationStyle) {
      case 'none':
        return { initial: false as const, animate: { opacity: 1 }, transition: { duration: 0 } };
      case 'fade':
        return {
          initial: { opacity: 0 },
          whileInView: { opacity: 1 },
          viewport: { once: true, amount: 'some' as const },
          transition: { duration: 0.6, ease: 'easeOut' as const },
        };
      case 'slide':
        return {
          initial: { opacity: 0, y: 44 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 'some' as const },
          transition: { duration: 0.65, ease: 'easeOut' as const },
        };
      case 'subtle':
      default:
        return {
          initial: { opacity: 0, y: 16 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 'some' as const },
          transition: { duration: 0.4 },
        };
    }
  }, [animationStyle]);

  const isDark = portfolio.theme.backgroundMode === 'dark';
  const accent = portfolio.theme.primaryColor || '#2563EB';
  const compact = portfolio.theme.layoutDensity === 'compact';
  const template = portfolio.templateId || 'editorial';

  const [selectedSkillCategory, setSelectedSkillCategory] = useState<string>(ALL_CATEGORIES_KEY);
  const [viewingCert, setViewingCert] = useState<CertificationItem | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cursorInside, setCursorInside] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);

  // Mouse-tracking reactive spotlight motion values
  const rawMouseX = useMotionValue(-999);
  const rawMouseY = useMotionValue(-999);
  const smoothX = useSpring(rawMouseX, { stiffness: 210, damping: 30, mass: 0.5 });
  const smoothY = useSpring(rawMouseY, { stiffness: 210, damping: 30, mass: 0.5 });

  const spotlightBg = useMotionTemplate`radial-gradient(560px circle at ${smoothX}px ${smoothY}px, ${accent}${
    isDark ? '26' : '1a'
  }, transparent 70%)`;
  const spotlightCore = useMotionTemplate`radial-gradient(190px circle at ${smoothX}px ${smoothY}px, ${accent}${
    isDark ? '22' : '14'
  }, transparent 75%)`;
  const gridMask = useMotionTemplate`radial-gradient(340px circle at ${smoothX}px ${smoothY}px, rgba(0,0,0,0.95) 0%, transparent 80%)`;

  const { scrollYProgress } = useScroll();
  const scrollScale = useSpring(scrollYProgress, { stiffness: 160, damping: 28, restDelta: 0.001 });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    rawMouseX.set(e.clientX - rect.left);
    rawMouseY.set(e.clientY - rect.top);
    if (!cursorInside) setCursorInside(true);
  };

  const handleMouseLeave = () => {
    setCursorInside(false);
  };

  const certifications = profile.certifications ?? [];

  const headingFontClass =
    template === 'terminal'
      ? 'font-code'
      : template === 'bento'
        ? 'font-display tracking-tighter'
        : template === 'monograph'
          ? 'font-editorial'
          : template === 'gallery'
            ? 'font-editorial tracking-tight'
            : portfolio.theme.fontPairing === 'fraunces-dm'
              ? 'font-editorial'
              : portfolio.theme.fontPairing === 'mono-jakarta'
                ? 'font-code'
                : 'font-display';

  const surfaceBg = isDark
    ? template === 'obsidian'
      ? 'bg-neutral-950 text-neutral-100'
      : template === 'terminal'
        ? 'bg-black text-emerald-50'
        : template === 'aurora'
          ? 'bg-gradient-to-b from-indigo-950 via-slate-950 to-slate-950 text-slate-100'
          : 'bg-slate-950 text-slate-100'
    : template === 'monograph'
      ? 'bg-stone-50 text-stone-900'
      : template === 'slate'
        ? 'bg-slate-50 text-slate-900'
        : template === 'gallery'
          ? 'bg-neutral-50 text-neutral-900'
          : template === 'bento'
            ? 'bg-slate-100 text-slate-900'
            : 'bg-white text-slate-900';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const borderClass = isDark ? 'border-slate-800' : 'border-slate-200';
  const cardBg =
    template === 'terminal'
      ? 'bg-emerald-950/40 backdrop-blur-sm border-emerald-900/60'
      : template === 'gallery'
        ? 'bg-white shadow-sm'
        : template === 'bento'
          ? 'bg-white shadow-md'
          : template === 'slate'
            ? 'bg-white'
            : isDark
              ? 'bg-slate-900/70 backdrop-blur-sm'
              : 'bg-slate-50/85 backdrop-blur-sm';
  const elevatedCardBg = isDark ? 'bg-slate-900' : 'bg-white';

  const skillCategories = useMemo(() => {
    const cats = Array.from(new Set(skills.map((s) => s.category || 'General')));
    return [ALL_CATEGORIES_KEY, ...cats];
  }, [skills]);

  const activeCategory = skillCategories.includes(selectedSkillCategory)
    ? selectedSkillCategory
    : ALL_CATEGORIES_KEY;

  const visibleSkills = useMemo(() => {
    if (activeCategory === ALL_CATEGORIES_KEY) return skills;
    return skills.filter((s) => (s.category || 'General') === activeCategory);
  }, [skills, activeCategory]);

  const sectionSpacing = compact ? 'py-8 @2xl:py-10' : 'py-10 @2xl:py-16';
  const containerWidth =
    template === 'monograph'
      ? 'max-w-4xl'
      : template === 'slate'
        ? 'max-w-5xl'
        : template === 'bento' || template === 'gallery'
          ? 'max-w-7xl'
          : 'max-w-6xl';
  const { sections } = portfolio;

  const showCertifications = sections.certifications !== false && certifications.length > 0;

  const navItems = useMemo(() => {
    const items: Array<{ href: string; label: string }> = [];
    if (sections.about && tr(profile.aboutMe, profile.aboutMeAr)) {
      items.push({ href: '#about', label: isAr ? 'نبذة عني' : 'About' });
    }
    if (sections.skills && skills.length > 0) {
      items.push({ href: '#skills', label: isAr ? 'المهارات' : 'Skills' });
    }
    if (showCertifications) {
      items.push({ href: '#certifications', label: isAr ? 'الشهادات' : 'Certifications' });
    }
    if (sections.projects && projects.length > 0) {
      items.push({ href: '#projects', label: isAr ? 'المشاريع' : 'Projects' });
    }
    if (sections.experience && profile.experience.length > 0) {
      items.push({ href: '#experience', label: isAr ? 'الخبرات' : 'Experience' });
    }
    if (sections.education && profile.education.length > 0) {
      items.push({ href: '#education', label: isAr ? 'التعليم' : 'Education' });
    }
    if (sections.contact) {
      items.push({ href: '#contact', label: isAr ? 'تواصل' : 'Contact' });
    }
    return items;
  }, [sections, profile, skills.length, showCertifications, projects.length, isAr]);

  return (
    <div
      ref={rootRef}
      dir={isRtl ? 'rtl' : 'ltr'}
      data-no-translate={languageOverride === 'en' ? '' : undefined}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`@container min-h-full relative overflow-x-hidden transition-colors ${surfaceBg}`}
    >
      {/* Scroll reading progress bar */}
      <motion.div
        style={{
          scaleX: scrollScale,
          backgroundColor: accent,
          transformOrigin: isRtl ? '100% 50%' : '0% 50%',
        }}
        className="fixed top-0 left-0 right-0 h-[2.5px] z-50 pointer-events-none"
      />

      {/* Animated Moving Ambient Background Orbs + Subtle Architectural Grid */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0" aria-hidden="true">
        {/* Static faint architectural grid */}
        <div
          style={{
            backgroundImage: isDark
              ? 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)'
              : 'radial-gradient(rgba(15,23,42,0.12) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
          className="absolute inset-0 opacity-45"
        />

        {/* Floating Orb 1 */}
        <motion.div
          animate={{
            x: [0, 75, -35, 0],
            y: [0, -55, 45, 0],
            scale: [1, 1.14, 0.94, 1],
          }}
          transition={{
            duration: 18,
            repeat: Infinity,
            repeatType: 'mirror',
            ease: 'easeInOut',
          }}
          style={{
            background: `radial-gradient(circle, ${accent}${isDark ? '2c' : '1d'} 0%, transparent 68%)`,
          }}
          className="absolute -top-32 -start-24 w-[480px] h-[480px] rounded-full blur-3xl"
        />

        {/* Floating Orb 2 */}
        <motion.div
          animate={{
            x: [0, -80, 40, 0],
            y: [0, 70, -40, 0],
            scale: [1, 0.9, 1.12, 1],
          }}
          transition={{
            duration: 22,
            repeat: Infinity,
            repeatType: 'mirror',
            ease: 'easeInOut',
          }}
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(56,189,248,0.18) 0%, transparent 68%)'
              : 'radial-gradient(circle, rgba(99,102,241,0.13) 0%, transparent 68%)',
          }}
          className="absolute top-[36%] -end-32 w-[520px] h-[520px] rounded-full blur-3xl"
        />

        {/* Floating Orb 3 */}
        <motion.div
          animate={{
            x: [0, 50, -60, 0],
            y: [0, -45, 35, 0],
            scale: [1, 1.08, 0.95, 1],
          }}
          transition={{
            duration: 26,
            repeat: Infinity,
            repeatType: 'mirror',
            ease: 'easeInOut',
          }}
          style={{
            background: `radial-gradient(circle, ${accent}${isDark ? '20' : '14'} 0%, transparent 70%)`,
          }}
          className="absolute bottom-[-120px] start-[22%] w-[440px] h-[440px] rounded-full blur-3xl"
        />

        {/* Interactive Mouse-Tracking Spotlight Layers */}
        <motion.div
          animate={{ opacity: cursorInside ? 1 : 0 }}
          transition={{ duration: 0.25 }}
          style={{ background: spotlightBg }}
          className="absolute inset-0"
        />
        <motion.div
          animate={{ opacity: cursorInside ? 1 : 0 }}
          transition={{ duration: 0.2 }}
          style={{ background: spotlightCore }}
          className="absolute inset-0"
        />
        {/* Illuminated Accent Dot Grid following cursor */}
        <motion.div
          animate={{ opacity: cursorInside ? 1 : 0 }}
          transition={{ duration: 0.25 }}
          style={{
            backgroundImage: `radial-gradient(${accent} 1.35px, transparent 1.35px)`,
            backgroundSize: '28px 28px',
            maskImage: gridMask,
            WebkitMaskImage: gridMask,
          }}
          className="absolute inset-0 opacity-60"
        />
      </div>

      {/* Header / Nav */}
      <header className={`relative z-20 border-b ${borderClass} backdrop-blur-sm`}>
        <div className={`${containerWidth} mx-auto px-4 @2xl:px-6 py-3.5 @2xl:py-5 flex items-center justify-between gap-3 @2xl:gap-6`}>
          <span className={`text-sm @2xl:text-base font-semibold tracking-tight truncate min-w-0 ${headingFontClass}`}>
            {profile.fullName || (isAr ? 'ملف الأعمال' : 'Developer Portfolio')}
          </span>

          {/* Tablet/Desktop Horizontal Nav */}
          <nav className={`hidden @2xl:flex items-center gap-6 text-sm ${mutedText}`}>
            {navItems.map((item) => (
              <a key={item.href} href={item.href} className="hover:opacity-80 whitespace-nowrap">
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {sections.contact && profile.email ? (
              <a
                href={`mailto:${profile.email}`}
                style={{ backgroundColor: accent }}
                className="px-3 @2xl:px-4 py-1.5 @2xl:py-2 text-xs font-medium text-white rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                {isAr ? 'تواصل معي' : 'Get in Touch'}
              </a>
            ) : (
              <span className="text-xs opacity-60 whitespace-nowrap">
                {isAr ? 'بورتفوليو' : 'Portfolio'}
              </span>
            )}

            {navItems.length > 0 && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={isAr ? 'القائمة' : 'Toggle menu'}
                className={`@2xl:hidden p-1.5 rounded-lg border ${borderClass} cursor-pointer`}
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Always-Visible Mobile Section Quick Strip (< @2xl) */}
        {navItems.length > 0 && (
          <nav
            aria-label={isAr ? 'أقسام السيرة الذاتية' : 'Portfolio sections'}
            className={`@2xl:hidden flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-3 py-2 border-t ${borderClass} text-[11px] font-medium leading-5 ${mutedText}`}
          >
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="whitespace-nowrap shrink-0 hover:opacity-80 py-0.5"
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}

        {/* Expandable Mobile Vertical Navigation List */}
        {mobileMenuOpen && navItems.length > 0 && (
          <div className={`@2xl:hidden border-t ${borderClass} ${elevatedCardBg} px-4 py-3 space-y-1`}>
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`block px-3 py-2 text-sm font-medium rounded-lg hover:opacity-80 ${mutedText}`}
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </header>

      <main className={`relative z-10 ${containerWidth} mx-auto px-4 @2xl:px-6`}>
        {/* HERO SECTION */}
        {sections.hero && (
          <section className={`${sectionSpacing} border-b ${borderClass}`}>
            <div className="grid grid-cols-1 @2xl:grid-cols-12 gap-6 @2xl:gap-10 items-center">
              {profile.avatarUrl && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                  whileHover={{ y: -4, scale: 1.02 }}
                  className="order-first @2xl:order-last @2xl:col-span-4 flex justify-center @2xl:justify-end"
                >
                  <div
                    style={{ boxShadow: `0 18px 42px -18px ${accent}45` }}
                    className={`w-36 h-40 @md:w-44 @md:h-48 @2xl:w-56 @2xl:h-64 rounded-2xl overflow-hidden border ${borderClass} ${elevatedCardBg}`}
                  >
                    <SafeImage
                      src={profile.avatarUrl}
                      alt={`${profile.fullName} portrait`}
                      className="w-full h-full object-cover object-top"
                      fallbackTitle={profile.fullName}
                    />
                  </div>
                </motion.div>
              )}

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className={`order-last @2xl:order-first text-center @2xl:text-start ${
                  profile.avatarUrl ? '@2xl:col-span-8' : '@2xl:col-span-12'
                }`}
              >
                {tr(profile.location, profile.locationAr) && (
                  <p className={`text-xs font-medium mb-2.5 flex items-center justify-center @2xl:justify-start gap-1.5 ${mutedText}`}>
                    <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
                    <span>{tr(profile.location, profile.locationAr)}</span>
                  </p>
                )}
                <h1
                  className={`${headingFontClass} text-2xl @md:text-3xl @2xl:text-5xl font-bold tracking-tight leading-tight text-balance`}
                >
                  {profile.fullName || (isAr ? 'اسمك الكامل' : 'Your Name')}
                </h1>
                <p className="mt-2.5 text-base @2xl:text-xl font-medium" style={{ color: accent }}>
                  {tr(profile.professionalTitle, profile.professionalTitleAr) || (isAr ? 'مهندس برمجيات' : 'Software Engineer')}
                </p>

                <div className="mt-6 @2xl:mt-7 flex flex-wrap items-center justify-center @2xl:justify-start gap-2.5 @2xl:gap-3.5">
                  {sections.projects && (
                    <motion.a
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      href="#projects"
                      style={{ backgroundColor: accent }}
                      className="px-4 @2xl:px-5 py-2.5 text-xs @2xl:text-sm font-medium text-white rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      {isAr ? 'عرض أبرز الأعمال' : 'View Selected Work'}
                    </motion.a>
                  )}
                  {profile.socialLinks.github && (
                    <motion.a
                      whileHover={{ y: -2 }}
                      href={profile.socialLinks.github}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-2 px-3.5 @2xl:px-4 py-2.5 text-xs @2xl:text-sm font-medium rounded-lg border ${borderClass} hover:opacity-80 whitespace-nowrap`}
                    >
                      <Github className="w-4 h-4" />
                      <span>GitHub</span>
                    </motion.a>
                  )}
                  {profile.socialLinks.linkedin && (
                    <motion.a
                      whileHover={{ y: -2 }}
                      href={profile.socialLinks.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-2 px-3.5 @2xl:px-4 py-2.5 text-xs @2xl:text-sm font-medium rounded-lg border ${borderClass} hover:opacity-80 whitespace-nowrap`}
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>LinkedIn</span>
                    </motion.a>
                  )}
                </div>
              </motion.div>
            </div>
          </section>
        )}

        {/* ABOUT SECTION */}
        {sections.about && tr(profile.aboutMe, profile.aboutMeAr) && (
          <motion.section
            id="about"
            {...sectionMotion}
            className={`${sectionSpacing} border-b ${borderClass}`}
          >
            <div className="grid grid-cols-1 @3xl:grid-cols-12 gap-6 @2xl:gap-8 items-start">
              <div className="@3xl:col-span-4 space-y-5">
                <div>
                  <div className="w-9 h-1 rounded-full mb-3" style={{ backgroundColor: accent }} />
                  <h2 className={`${headingFontClass} text-xl @2xl:text-2xl font-semibold tracking-tight`}>
                    {isAr ? 'نبذة عني' : 'About Me'}
                  </h2>
                  <p className={`text-sm mt-1.5 ${mutedText}`}>
                    {isAr
                      ? 'نظرة عامة على المسار الهندسي، الخبرة، وأبرز القدرات.'
                      : 'Engineering focus, background, and technical snapshot.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <motion.div whileHover={{ y: -3 }} className={`p-3.5 rounded-xl border ${borderClass} ${cardBg}`}>
                    <p className={`text-[11px] font-medium ${mutedText}`}>{isAr ? 'المشاريع' : 'Projects'}</p>
                    <p className="text-xl font-semibold tabular-nums mt-1">{projects.length}</p>
                  </motion.div>
                  <motion.div whileHover={{ y: -3 }} className={`p-3.5 rounded-xl border ${borderClass} ${cardBg}`}>
                    <p className={`text-[11px] font-medium ${mutedText}`}>{isAr ? 'المهارات' : 'Skills'}</p>
                    <p className="text-xl font-semibold tabular-nums mt-1">{skills.length}</p>
                  </motion.div>
                  <motion.div whileHover={{ y: -3 }} className={`p-3.5 rounded-xl border ${borderClass} ${cardBg}`}>
                    <p className={`text-[11px] font-medium ${mutedText}`}>{isAr ? 'الشهادات' : 'Certifications'}</p>
                    <p className="text-xl font-semibold tabular-nums mt-1">{certifications.length}</p>
                  </motion.div>
                  <motion.div whileHover={{ y: -3 }} className={`p-3.5 rounded-xl border ${borderClass} ${cardBg}`}>
                    <p className={`text-[11px] font-medium ${mutedText}`}>{isAr ? 'الخبرات' : 'Experience'}</p>
                    <p className="text-xl font-semibold tabular-nums mt-1">{profile.experience.length}</p>
                  </motion.div>
                </div>
              </div>

              <div className="@3xl:col-span-8">
                <div className={`p-5 @2xl:p-8 rounded-2xl border ${borderClass} ${cardBg} space-y-4`}>
                  {tr(profile.aboutMe, profile.aboutMeAr)
                    .split('\n')
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((para, i) => (
                      <p
                        key={i}
                        className={`leading-relaxed ${
                          i === 0 ? 'text-sm @2xl:text-lg font-normal' : `text-sm @2xl:text-base ${mutedText}`
                        }`}
                      >
                        {para}
                      </p>
                    ))}

                  {(profile.email || tr(profile.location, profile.locationAr) || profile.socialLinks.website) && (
                    <div className={`pt-4 mt-2 border-t ${borderClass} flex flex-wrap items-center gap-x-5 gap-y-2 text-xs ${mutedText}`}>
                      {tr(profile.location, profile.locationAr) && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
                          <span>{tr(profile.location, profile.locationAr)}</span>
                        </span>
                      )}
                      {profile.email && (
                        <a href={`mailto:${profile.email}`} className="inline-flex items-center gap-1.5 hover:underline break-all">
                          <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
                          <span>{profile.email}</span>
                        </a>
                      )}
                      {profile.socialLinks.website && (
                        <a
                          href={profile.socialLinks.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
                          <span>{isAr ? 'الموقع الإلكتروني' : 'Website'}</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.section>
        )}

        {/* SKILLS SECTION — GRID OF SQUARE TILE BOXES */}
        {sections.skills && skills.length > 0 && (
          <motion.section
            id="skills"
            {...sectionMotion}
            className={`${sectionSpacing} border-b ${borderClass}`}
          >
            <div className="flex flex-col @2xl:flex-row @2xl:items-end justify-between gap-4 mb-6 @2xl:mb-8">
              <div>
                <div className="w-9 h-1 rounded-full mb-3" style={{ backgroundColor: accent }} />
                <h2 className={`${headingFontClass} text-xl @2xl:text-2xl font-semibold tracking-tight`}>
                  {isAr ? 'المهارات التقنية' : 'Technical Capabilities'}
                </h2>
              </div>

              {skillCategories.length > 2 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {skillCategories.map((cat) => {
                    const active = activeCategory === cat;
                    const label = cat === ALL_CATEGORIES_KEY ? (isAr ? 'الكل' : 'All') : cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedSkillCategory(cat)}
                        style={active ? { backgroundColor: accent, borderColor: accent } : undefined}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'text-white'
                            : `${borderClass} ${mutedText} hover:opacity-80`
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 @lg:grid-cols-3 @2xl:grid-cols-4 @4xl:grid-cols-5 gap-3 @2xl:gap-3.5">
              {visibleSkills.map((sk, idx) => {
                const rank = skillLevelRank(sk.level);
                return (
                  <motion.div
                    key={sk.id}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.02, 0.25) }}
                    whileHover={{ y: -4, scale: 1.02 }}
                    className={`p-3.5 @2xl:p-4 rounded-xl border ${borderClass} ${cardBg} min-h-[104px] @2xl:min-h-[112px] flex flex-col justify-between gap-3 transition-colors`}
                  >
                    <div>
                      <p className={`text-[11px] font-medium truncate ${mutedText}`}>
                        {sk.category || (isAr ? 'عام' : 'Core')}
                      </p>
                      <h3 className="text-sm font-semibold mt-1 leading-snug line-clamp-2">
                        {sk.name}
                      </h3>
                    </div>

                    <div>
                      <div className="grid grid-cols-4 gap-1 mb-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <span
                            key={step}
                            style={step <= rank ? { backgroundColor: accent } : undefined}
                            className={`h-1 rounded-full ${
                              step <= rank
                                ? ''
                                : isDark
                                  ? 'bg-slate-800'
                                  : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <p className={`text-[11px] ${mutedText}`}>{localizeSkillLevel(sk.level, isAr)}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.section>
        )}

        {/* CERTIFICATIONS SECTION — DEDICATED CREDENTIAL TICKETS */}
        {showCertifications && (
          <motion.section
            id="certifications"
            {...sectionMotion}
            className={`${sectionSpacing} border-b ${borderClass}`}
          >
            <div className="flex items-end justify-between gap-3 mb-6 @2xl:mb-8">
              <div>
                <div className="w-9 h-1 rounded-full mb-3" style={{ backgroundColor: accent }} />
                <h2 className={`${headingFontClass} text-xl @2xl:text-2xl font-semibold tracking-tight`}>
                  {isAr ? 'الشهادات والاعتمادات' : 'Certifications & Credentials'}
                </h2>
              </div>
              <span className={`text-xs tabular-nums shrink-0 ${mutedText}`}>
                {isAr
                  ? `${certifications.length} شهادة`
                  : `${certifications.length} credential${certifications.length === 1 ? '' : 's'}`}
              </span>
            </div>

            <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-4 @2xl:gap-5">
              {certifications.map((cert, idx) => (
                <motion.article
                  key={cert.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.28, delay: idx * 0.04 }}
                  whileHover={{ y: -4 }}
                  className={`p-4 @2xl:p-6 rounded-xl border ${borderClass} ${cardBg} flex flex-col justify-between gap-4`}
                >
                  {isImageAsset(cert.certificateFileUrl) && (
                    <img
                      src={cert.certificateFileUrl}
                      alt={tr(cert.name, cert.nameAr)}
                      loading="lazy"
                      className="w-full h-36 object-cover rounded-lg border border-black/5 dark:border-white/10"
                    />
                  )}
                  <div className="flex items-start gap-3.5 @2xl:gap-4">
                    <div
                      style={{ backgroundColor: `${accent}18`, color: accent }}
                      className="w-10 h-10 @2xl:w-11 @2xl:h-11 rounded-xl flex items-center justify-center shrink-0"
                    >
                      <Award className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className={`${headingFontClass} text-base font-semibold leading-snug`}>
                        {tr(cert.name, cert.nameAr)}
                      </h3>
                      <p className="text-sm font-medium mt-1" style={{ color: accent }}>
                        {tr(cert.issuer, cert.issuerAr) || (isAr ? 'جهة معتمدة' : 'Accredited Issuer')}
                      </p>
                      <div className={`mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${mutedText}`}>
                        {cert.issueDate && (
                          <span className="tabular-nums">
                            {isAr ? `الإصدار: ${cert.issueDate}` : `Issued: ${cert.issueDate}`}
                          </span>
                        )}
                        {cert.credentialId && (
                          <span className="font-code break-all">
                            {isAr ? `المعرف: ${cert.credentialId}` : `ID: ${cert.credentialId}`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {(cert.certificateFileUrl || cert.credentialUrl) && (
                    <div className={`pt-3.5 border-t ${borderClass} flex flex-wrap items-center gap-3`}>
                      {cert.certificateFileUrl && (
                        <button
                          type="button"
                          onClick={() => setViewingCert(cert)}
                          style={{ color: accent }}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{isAr ? 'عرض الشهادة' : 'View Certificate'}</span>
                        </button>
                      )}
                      {cert.credentialUrl && (
                        <a
                          href={cert.credentialUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${mutedText} hover:underline`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{isAr ? 'التحقق من الشهادة' : 'Verify Credential'}</span>
                        </a>
                      )}
                    </div>
                  )}
                </motion.article>
              ))}
            </div>
          </motion.section>
        )}

        {/* PROJECTS SECTION — 2-COLUMN SIDE-BY-SIDE VISUAL GRID */}
        {sections.projects && projects.length > 0 && (
          <motion.section
            id="projects"
            {...sectionMotion}
            className={`${sectionSpacing} border-b ${borderClass}`}
          >
            <div className="flex items-end justify-between gap-3 mb-6 @2xl:mb-8">
              <div>
                <div className="w-9 h-1 rounded-full mb-3" style={{ backgroundColor: accent }} />
                <h2 className={`${headingFontClass} text-xl @2xl:text-2xl font-semibold tracking-tight`}>
                  {isAr ? 'أبرز المشاريع' : 'Selected Projects'}
                </h2>
              </div>
              <span className={`text-xs tabular-nums shrink-0 ${mutedText}`}>
                {isAr ? `${projects.length} مشاريع` : `${projects.length} projects`}
              </span>
            </div>

            <div
              className={
                template === 'bento'
                  ? 'grid grid-cols-1 @2xl:grid-cols-3 gap-5 @2xl:gap-6'
                  : 'grid grid-cols-1 @2xl:grid-cols-2 gap-5 @2xl:gap-6'
              }
            >
              {projects.map((project, index) => (
                <motion.article
                  key={project.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.3, delay: Math.min(index * 0.05, 0.25) }}
                  whileHover={{ y: -5 }}
                  className={`group ${template === 'bento' ? 'rounded-2xl' : 'rounded-xl'} border ${borderClass} ${cardBg} overflow-hidden flex flex-col ${
                    template === 'bento' && index === 0 ? '@2xl:col-span-2' : ''
                  }`}
                >
                  {/* Visual Top Header (Image or Structured Project Blueprint Card) */}
                  {project.imageUrl ? (
                    <div className={`aspect-[16/9] w-full overflow-hidden border-b ${borderClass}`}>
                      <SafeImage
                        src={project.imageUrl}
                        alt={tr(project.title, project.titleAr)}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        fallbackTitle={tr(project.title, project.titleAr)}
                      />
                    </div>
                  ) : (
                    <div
                      style={{
                        background: isDark
                          ? `linear-gradient(135deg, ${accent}24 0%, rgba(15,23,42,0.92) 100%)`
                          : `linear-gradient(135deg, ${accent}18 0%, rgba(248,250,252,0.96) 100%)`,
                      }}
                      className={`aspect-[16/9] w-full border-b ${borderClass} p-5 @2xl:p-6 flex flex-col justify-between relative overflow-hidden`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className={`font-code text-xs font-semibold ${mutedText}`}>
                          {isAr ? `مشروع ${String(index + 1).padStart(2, '0')}` : `PROJECT ${String(index + 1).padStart(2, '0')}`}
                        </span>
                        <FolderGit2 className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" style={{ color: accent }} />
                      </div>
                      <div>
                        <p className={`${headingFontClass} text-base @2xl:text-xl font-bold leading-snug line-clamp-2`}>
                          {tr(project.title, project.titleAr)}
                        </p>
                        {project.technologies.length > 0 && (
                          <p className="text-xs font-medium mt-1.5 truncate" style={{ color: accent }}>
                            {project.technologies.slice(0, 4).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="p-4 @2xl:p-6 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className={`${headingFontClass} text-base @2xl:text-lg font-semibold leading-snug`}>
                          {tr(project.title, project.titleAr)}
                        </h3>
                        {typeof project.stars === 'number' && project.stars > 0 && (
                          <span className={`inline-flex items-center gap-1 text-xs tabular-nums shrink-0 ${mutedText}`}>
                            <Star className="w-3.5 h-3.5" style={{ color: accent }} />
                            {project.stars}
                          </span>
                        )}
                      </div>
                      {project.technologies.length > 0 && (
                        <p className={`mt-1.5 text-xs ${mutedText}`}>
                          {project.technologies.join(' · ')}
                        </p>
                      )}
                      <p className={`mt-3 text-sm leading-relaxed ${mutedText}`}>
                        {tr(project.description, project.descriptionAr)}
                      </p>
                    </div>

                    <div className={`pt-4 border-t ${borderClass} flex flex-wrap items-center gap-4 text-xs font-medium`}>
                      {project.githubUrl && (
                        <a
                          href={project.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <Github className="w-3.5 h-3.5" />
                          <span>{isAr ? 'الكود المصدري' : 'Source Code'}</span>
                        </a>
                      )}
                      {project.liveUrl && (
                        <a
                          href={project.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: accent }}
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{isAr ? 'معاينة حية' : 'Live Demo'}</span>
                        </a>
                      )}
                      {portfolio.slug && (
                        <a
                          href={`/print/${portfolio.slug}?project=${encodeURIComponent(project.id)}&auto=1`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>{isAr ? 'تحميل PDF' : 'Download PDF'}</span>
                        </a>
                      )}
                      {!project.githubUrl && !project.liveUrl && (
                        <span className={mutedText}>{isAr ? 'دراسة حالة' : 'Case Study'}</span>
                      )}
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          </motion.section>
        )}

        {/* EXPERIENCE SECTION */}
        {sections.experience && profile.experience.length > 0 && (
          <motion.section
            id="experience"
            {...sectionMotion}
            className={`${sectionSpacing} border-b ${borderClass}`}
          >
            <div className="mb-6 @2xl:mb-8">
              <div className="w-9 h-1 rounded-full mb-3" style={{ backgroundColor: accent }} />
              <h2 className={`${headingFontClass} text-xl @2xl:text-2xl font-semibold tracking-tight`}>
                {isAr ? 'الخبرات العملية' : 'Experience'}
              </h2>
            </div>
            <div className="space-y-4 @2xl:space-y-5">
              {profile.experience.map((exp, idx) => (
                <motion.div
                  key={exp.id}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.28, delay: idx * 0.04 }}
                  whileHover={{ x: isRtl ? -4 : 4 }}
                  className={`p-4 @2xl:p-6 rounded-xl border ${borderClass} ${cardBg} grid grid-cols-1 @2xl:grid-cols-12 gap-3 @2xl:gap-4`}
                >
                  <div className="@2xl:col-span-4">
                    <h3 className="font-semibold text-base">{tr(exp.role, exp.roleAr)}</h3>
                    <p className="text-sm font-medium mt-0.5" style={{ color: accent }}>
                      {tr(exp.company, exp.companyAr)}
                    </p>
                    <p className={`text-xs mt-1 tabular-nums ${mutedText}`}>
                      {exp.startDate} — {exp.current ? (isAr ? 'حتى الآن' : 'Present') : exp.endDate || (isAr ? 'حتى الآن' : 'Present')}
                      {exp.location ? ` · ${exp.location}` : ''}
                    </p>
                  </div>
                  <div className="@2xl:col-span-8">
                    <p className={`text-sm leading-relaxed ${mutedText}`}>{tr(exp.description, exp.descriptionAr)}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.section>
        )}

        {/* EDUCATION SECTION */}
        {sections.education && profile.education.length > 0 && (
          <motion.section
            id="education"
            {...sectionMotion}
            className={`${sectionSpacing} border-b ${borderClass}`}
          >
            <div className="mb-6 @2xl:mb-8">
              <div className="w-9 h-1 rounded-full mb-3" style={{ backgroundColor: accent }} />
              <h2 className={`${headingFontClass} text-xl @2xl:text-2xl font-semibold tracking-tight`}>
                {isAr ? 'التعليم والمؤهلات' : 'Education'}
              </h2>
            </div>
            <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-4 @2xl:gap-6">
              {profile.education.map((edu, idx) => (
                <motion.div
                  key={edu.id}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.28, delay: idx * 0.05 }}
                  whileHover={{ y: -3 }}
                  className={`p-4 @2xl:p-6 rounded-xl border ${borderClass} ${cardBg}`}
                >
                  <p className={`text-xs tabular-nums ${mutedText}`}>
                    {edu.startYear} — {edu.endYear}
                  </p>
                  <h3 className="font-semibold text-base mt-1">{tr(edu.degree, edu.degreeAr)}</h3>
                  <p className="text-sm font-medium mt-0.5" style={{ color: accent }}>
                    {edu.institution}
                  </p>
                  {tr(edu.field, edu.fieldAr) && <p className={`text-xs mt-1 ${mutedText}`}>{tr(edu.field, edu.fieldAr)}</p>}
                  {tr(edu.description, edu.descriptionAr) && (
                    <p className={`text-sm mt-3 leading-relaxed ${mutedText}`}>{tr(edu.description, edu.descriptionAr)}</p>
                  )}
                </motion.div>
              ))}
            </div>
          </motion.section>
        )}

        {/* CONTACT SECTION */}
        {sections.contact && (
          <motion.section
            id="contact"
            {...sectionMotion}
            className={sectionSpacing}
          >
            <div className={`p-5 @2xl:p-8 rounded-2xl border ${borderClass} ${cardBg} flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-5`}>
              <div className="min-w-0">
                <h2 className={`${headingFontClass} text-xl @2xl:text-2xl font-semibold tracking-tight`}>
                  {isAr ? 'دعنا نبني مشروعاً مميزاً معاً' : 'Let’s build something together'}
                </h2>
                <p className={`mt-2 text-sm max-w-xl ${mutedText}`}>
                  {isAr
                    ? 'متاح للفرص الهندسية بدوام كامل، الاستشارات التقنية، والمشاريع البرمجية مفتوحة المصدر.'
                    : 'Available for full-time engineering roles, technical architecture consulting, and open-source collaboration.'}
                </p>
                <div className={`mt-4 flex flex-wrap items-center gap-4 text-sm ${mutedText}`}>
                  {profile.email && (
                    <a href={`mailto:${profile.email}`} className="inline-flex items-center gap-2 hover:underline break-all">
                      <Mail className="w-4 h-4 shrink-0" style={{ color: accent }} />
                      <span>{profile.email}</span>
                    </a>
                  )}
                  {profile.phone && (() => {
                    const href = whatsappHref(profile.phone);
                    const content = (
                      <>
                        <Phone className="w-4 h-4 shrink-0" style={{ color: accent }} />
                        <span>{profile.phone}</span>
                      </>
                    );

                    return href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={isAr ? `التواصل عبر واتساب على ${profile.phone}` : `Contact via WhatsApp at ${profile.phone}`}
                        className="inline-flex items-center gap-2 tabular-nums hover:underline"
                      >
                        {content}
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-2 tabular-nums">{content}</span>
                    );
                  })()}
                  {profile.socialLinks.website && (
                    <a
                      href={profile.socialLinks.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 hover:underline"
                    >
                      <Globe className="w-4 h-4 shrink-0" style={{ color: accent }} />
                      <span>{isAr ? 'الموقع الإلكتروني' : 'Website'}</span>
                    </a>
                  )}
                </div>
              </div>
              {profile.email && (
                <motion.a
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  href={`mailto:${profile.email}`}
                  style={{ backgroundColor: accent }}
                  className="px-5 py-3 text-sm font-medium text-white rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 self-start @2xl:self-center"
                >
                  {isAr ? 'إرسال بريد إلكتروني' : 'Send Email'}
                </motion.a>
              )}
            </div>
          </motion.section>
        )}
      </main>

      <footer className={`relative z-10 border-t ${borderClass} py-8`}>
        <div className={`${containerWidth} mx-auto px-4 @2xl:px-6 flex flex-col @sm:flex-row items-center justify-between gap-3 text-xs ${mutedText}`}>
          <span>© {new Date().getFullYear()} {profile.fullName || (isAr ? 'ملف الأعمال' : 'Developer Portfolio')}</span>
          <span>{isAr ? 'صُمم عبر PortfolioGenie' : 'Built with PortfolioGenie'}</span>
        </div>
      </footer>

      {/* Inline Certificate Preview Modal */}
      {viewingCert && viewingCert.certificateFileUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setViewingCert(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {tr(viewingCert.name, viewingCert.nameAr)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {tr(viewingCert.issuer, viewingCert.issuerAr)}
                  {viewingCert.issueDate ? ` · ${viewingCert.issueDate}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={viewingCert.certificateFileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {isAr ? 'فتح الملف كاملاً' : 'Open Full File'}
                </a>
                <button
                  type="button"
                  onClick={() => setViewingCert(null)}
                  aria-label="Close certificate preview"
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="bg-slate-100 dark:bg-slate-950 p-4 flex items-center justify-center max-h-[75vh] overflow-auto">
              {viewingCert.certificateFileUrl.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  title={tr(viewingCert.name, viewingCert.nameAr)}
                  src={viewingCert.certificateFileUrl}
                  className="w-full h-[65vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                />
              ) : (
                <SafeImage
                  src={viewingCert.certificateFileUrl}
                  alt={tr(viewingCert.name, viewingCert.nameAr)}
                  className="max-h-[65vh] w-auto rounded-lg object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


