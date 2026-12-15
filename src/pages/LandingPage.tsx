import { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Languages, Menu, Moon, Sparkles, Sun, X } from 'lucide-react';
import { motion } from 'motion/react';
import { SafeImage } from '../components/SafeImage.tsx';
import { ComingSoonBadge, ComingSoonButton } from '../components/ComingSoonBadge.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user, status } = useAuth();
  const { language, isRtl, toggleLanguage } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAr = language === 'ar';

  // The landing page paints before the session check answers, so for a moment
  // "signed in" is not known yet. Pointing every button at /signup during that
  // moment sent signed-in people back to the create-account form on the way in.
  // Until the check answers, send them to the workspace, which resolves to the
  // dashboard when they are signed in and to sign-in otherwise.
  const sessionSettled = status === 'signed-in' || status === 'signed-out';
  const workspaceHref = user ? '/dashboard' : sessionSettled ? '/signup' : '/dashboard';
  const studioHref = user ? '/dashboard/generate' : sessionSettled ? '/signup' : '/dashboard/generate';
  const accountHref = user ? '/dashboard' : sessionSettled ? '/login' : '/dashboard';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Top Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 sticky top-0 z-40 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 sm:gap-6">
          <Link
            to="/"
            className="flex items-center gap-2 text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white font-display whitespace-nowrap shrink-0"
          >
            <BrandLogo size={26} />
            <span>PortfolioGenie</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {isAr ? 'الإمكانيات' : 'Capabilities'}
            </a>
            <a href="#templates" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {isAr ? 'القوالب' : 'Templates'}
            </a>
            <a href="#plans" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {isAr ? 'الخطط' : 'Plans'}
            </a>
            <Link
              to={studioHref}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {isAr ? 'استوديو البورتفوليو' : 'Portfolio Studio'}
            </Link>
            <Link
              to={accountHref}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {user ? (isAr ? 'لوحة التحكم' : 'Dashboard') : (isAr ? 'تسجيل الدخول' : 'Sign In')}
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'عربي' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to={workspaceHref}
              className="hidden sm:inline-block px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {user ? (isAr ? 'فتح مساحة العمل' : 'Open Workspace') : (isAr ? 'ابدأ مجاناً' : 'Get Started')}
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={isAr ? 'فتح القائمة' : 'Toggle menu'}
              className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-1">
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {isAr ? 'الإمكانيات' : 'Capabilities'}
            </a>
            <a
              href="#templates"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {isAr ? 'القوالب' : 'Templates'}
            </a>
            <a
              href="#plans"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {isAr ? 'الخطط' : 'Plans'}
            </a>
            <Link
              to={studioHref}
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {isAr ? 'استوديو البورتفوليو' : 'Portfolio Studio'}
            </Link>
            <Link
              to={accountHref}
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {user ? (isAr ? 'لوحة التحكم' : 'Dashboard') : (isAr ? 'تسجيل الدخول' : 'Sign In')}
            </Link>
            <div className="pt-2">
              <Link
                to={workspaceHref}
                onClick={() => setMobileMenuOpen(false)}
                className="block w-full text-center px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {user ? (isAr ? 'فتح مساحة العمل' : 'Open Workspace') : (isAr ? 'ابدأ مجاناً' : 'Get Started')}
              </Link>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero Split */}
        <section className="relative overflow-hidden max-w-7xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-6 flex flex-col justify-center py-2"
            >
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
                {isAr ? 'منصة بناء بورتفوليو المطورين · مجانية 100%' : 'Developer Portfolio Architecture · 100% Free'}
              </p>
              <h1
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.65rem)' }}
                className="font-display font-bold tracking-tight leading-[1.08] text-slate-900 dark:text-white text-balance"
              >
                {isAr
                  ? 'أنشئ بورتفوليو برمجي متكامل من سيرتك الذاتية في دقائق.'
                  : 'Ship a refined engineering portfolio in minutes.'}
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {isAr
                  ? 'ارفع سيرتك الذاتية وصورتك الشخصية أو استورد مشاريع GitHub مباشرة، وحسّن كل قسم من خلال محادثة مباشرة، وانشر موقعك التفاعلي بالكامل باللغتين العربية والإنجليزية مجاناً.'
                  : 'Upload your CV and photo or import GitHub repositories, refine every section in a live chat panel, and publish a dynamic bilingual developer portfolio with zero paywalls.'}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to={studioHref}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{user ? (isAr ? 'أنشئ البورتفوليو' : 'Generate Portfolio') : (isAr ? 'أنشئ بورتفوليوك الآن' : 'Build Your Portfolio')}</span>
                  {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                </Link>
                <Link
                  to={accountHref}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg transition-colors whitespace-nowrap"
                >
                  {user ? (isAr ? 'لوحة التحكم' : 'Go to Dashboard') : (isAr ? 'تسجيل الدخول' : 'Sign In')}
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="lg:col-span-6"
            >
              <div className="h-full min-h-[320px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                <SafeImage
                  src="/src/assets/images/hero_portfolio_studio_1797020703248.jpg"
                  alt="Modern software engineer desk displaying a clean portfolio layout"
                  className="w-full h-full object-cover"
                  fallbackTitle="PortfolioGenie Studio"
                />
              </div>
            </motion.div>
          </div>

          {/* 4-column summary row below hero split */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 dark:border-slate-800 pt-8">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{isAr ? 'المصادقة' : 'Authentication'}</p>
              <p className="text-sm font-semibold mt-1">{isAr ? 'البريد، Google و GitHub' : 'Email, Google & GitHub'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{isAr ? 'توليد السيرة' : 'CV Builder'}</p>
              <p className="text-sm font-semibold mt-1">{isAr ? 'رفع CV + محادثة' : 'CV Upload + Portfolio Chat'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{isAr ? 'التجربة البصرية' : 'Motion & Bilingual'}</p>
              <p className="text-sm font-semibold mt-1">{isAr ? 'خلفيات تفاعلية وعربي/إنجليزي' : 'Mouse Glow & EN / AR'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{isAr ? 'نموذج الوصول' : 'Access Model'}</p>
              <p className="text-sm font-semibold mt-1">{isAr ? 'مجاني بالكامل للأبد' : 'Completely Free Forever'}</p>
            </div>
          </div>
        </section>

        {/* Capabilities Bento */}
        <section id="features" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/30 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                {isAr
                  ? 'مسار عمل متكامل من السيرة الذاتية وGitHub إلى موقع منشور.'
                  : 'Structured workflow from CV & GitHub code to published portfolio.'}
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'كل قسم—من المهارات والشهادات والخبرات إلى إعدادات السيو—في مساحة عمل واحدة.'
                  : 'Every section—from technical skills, certificates, and experience to SEO metadata—lives in a unified workspace.'}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {isAr ? '01. توليد البورتفوليو ومزامنة GitHub' : '01. Portfolio Generation & GitHub Sync'}
                  </p>
                  <h3 className="font-display text-xl font-semibold mt-2">
                    {isAr
                      ? 'ارفع سيرتك الذاتية أو استورد مستودعات GitHub بضغطة زر'
                      : 'Upload your CV or import public repositories automatically'}
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    {isAr
                      ? 'قم برفع ملف CV وصورتك الشخصية لاستخراج المهارات والشهادات والمشاريع والخبرات فوراً، مع استيراد مستودعات GitHub ومراجعتها مباشرة عبر الشات.'
                      : 'Upload your CV and portrait photo to extract skills, certifications, experience, and projects instantly, or sync GitHub repositories directly into your live portfolio.'}
                  </p>
                </div>
                <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                  <SafeImage
                    src="/src/assets/images/project_cloud_mesh_1797020703605.jpg"
                    alt="Cloud systems engineering visualization"
                    className="w-full h-full object-cover"
                    fallbackTitle="GitHub Repository Sync"
                  />
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col gap-6">
                <div className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex-1">
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {isAr ? '02. مساعد كتابة البورتفوليو' : '02. Portfolio Writing Assistant'}
                  </p>
                  <h3 className="font-display text-xl font-semibold mt-2">
                    {isAr
                      ? 'عدّل البورتفوليو بالمحادثة المباشرة'
                      : 'Edit every section through live conversation'}
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isAr
                      ? 'اطلب من المساعد تعديل الألوان أو المهارات أو إضافة مشاريع وشهادات مثل CCNA ومشاهدة التحديث فوراً في المعاينة الحية.'
                      : 'Ask the assistant to refine narratives, update theme colors, add skills or projects, or attach certification PDFs right beside your live preview.'}
                  </p>
                  <ul className="mt-5 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>{isAr ? 'صياغة احترافية للنبذة الشخصية' : 'First-person bio drafting'}</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>{isAr ? 'فصل الشهادات عن المهارات مع إرفاق ملفات' : 'Dedicated certification tickets & PDF viewer'}</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>{isAr ? 'خلفيات متحركة وتتبع للماوس تلقائياً' : 'Animated backgrounds & mouse-tracking glow'}</span>
                    </li>
                  </ul>
                </div>

                <div className="p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {isAr ? '03. تسجيل دخول آمن ومتعدد' : '03. Secure Multi-Provider Auth'}
                  </p>
                  <h3 className="font-display text-xl font-semibold mt-2">
                    {isAr ? 'البريد الإلكتروني، Google و GitHub OAuth' : 'Email, Google OAuth 2.0, and GitHub OAuth'}
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isAr
                      ? 'سجّل الدخول فوراً عبر Google أو GitHub أو أنشئ حساباً ببريدك الإلكتروني مع حماية كاملة للجلسات.'
                      : 'Sign in immediately with Google or GitHub, create accounts with bcrypt-hashed passwords, and link multiple providers safely.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Templates Section */}
        <section id="templates" className="border-t border-slate-200 dark:border-slate-800 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                  {isAr ? 'أربعة قوالب احترافية بتخصيص فوري.' : 'Four architectural templates, live customization.'}
                </h2>
                <p className="mt-2 text-base text-slate-600 dark:text-slate-300">
                  {isAr
                    ? 'بدّل بين القوالب والألوان والخطوط واللغة مع خلفيات متحركة مدمجة لكل بورتفوليو.'
                    : 'Switch templates, accent colors, font pairings, and animated surface modes with instant preview.'}
                </p>
              </div>
              <Link
                to={studioHref}
                className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {isAr ? 'أنشئ بورتفوليوك الآن ←' : 'Build yours now →'}
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                <div className="aspect-[4/3] overflow-hidden border-b border-slate-200 dark:border-slate-800">
                  <SafeImage
                    src="/src/assets/images/template_minimal_editorial_1797020703696.jpg"
                    alt="Swiss Editorial portfolio template preview"
                    className="w-full h-full object-cover"
                    fallbackTitle="Editorial Template"
                  />
                </div>
                <div className="p-6">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Editorial · Monograph</p>
                  <h3 className="font-display text-lg font-semibold mt-1">
                    {isAr ? 'تصميم تحريري نظيف وتدرج بصري أنيق' : 'Clean Swiss Typography & Narrative Hierarchy'}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {isAr
                      ? 'مساحات متوازنة وشبكات مشاريع ومهارات مرتبة تبرز أعمالك الهندسية بوضوح.'
                      : 'Generous whitespace, crisp hairline dividers, and balanced project grids tailored for product-minded engineers.'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                <div className="aspect-[4/3] overflow-hidden border-b border-slate-200 dark:border-slate-800">
                  <SafeImage
                    src="/src/assets/images/template_dark_engineer_1797020704967.jpg"
                    alt="Obsidian dark developer portfolio template preview"
                    className="w-full h-full object-cover"
                    fallbackTitle="Obsidian & Bento Templates"
                  />
                </div>
                <div className="p-6">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Obsidian · Bento Grid</p>
                  <h3 className="font-display text-lg font-semibold mt-1">
                    {isAr ? 'أنماط داكنة عالية التباين وعرض تفاعلي' : 'High-Contrast Systems & Asymmetric Showcases'}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {isAr
                      ? 'خطوط تقنية حديثة وإضاءة تتبع حركة الماوس مع دعم الوضع الليلي والنهاري.'
                      : 'Monospaced technical accents, interactive cursor illumination, and dark/light surface calibration.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Plans */}
        <section id="plans" className="border-t border-slate-200 dark:border-slate-800 py-16 lg:py-20">
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">
                {isAr ? 'الخطط' : 'Plans'}
              </p>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                {isAr ? 'استخدمه مجاناً دلوقتي، والخطط المدفوعة لسه بتتجهز' : 'Free to use today, with paid plans on the way'}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'الخطة المجانية مستمرة زي ما هي. لو محتاج أكتر، الاشتراك هيفتح قريباً.'
                  : 'The free plan stays exactly as it is. If you need more, subscriptions open soon.'}
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 flex flex-col">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold">{isAr ? 'المجانية' : 'Free'}</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900 whitespace-nowrap">
                    {isAr ? 'متاحة الآن' : 'Available now'}
                  </span>
                </div>
                <p className="mt-4 font-display text-3xl font-bold">
                  $0
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> / {isAr ? 'للأبد' : 'forever'}</span>
                </p>
                <ul className="mt-5 space-y-2 text-sm text-slate-600 dark:text-slate-300 flex-1">
                  <li>{isAr ? 'إنشاء ونشر بورتفوليو كامل' : 'Build and publish a full portfolio'}</li>
                  <li>{isAr ? 'القوالب والتخصيص والنسخة العربية والإنجليزية' : 'Templates, customization, Arabic and English'}</li>
                  <li>{isAr ? 'استيراد GitHub وتحميل السيرة PDF' : 'GitHub import and CV/PDF download'}</li>
                </ul>
                <Link
                  to={workspaceHref}
                  className="mt-6 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  {user ? (isAr ? 'افتح لوحة التحكم' : 'Open Dashboard') : isAr ? 'ابدأ مجاناً' : 'Start free'}
                </Link>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-7 flex flex-col">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold">Pro</h3>
                  <ComingSoonBadge label={isAr ? 'قريباً' : 'Coming soon'} />
                </div>
                <p className="mt-4 font-display text-3xl font-bold">
                  $5
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> / {isAr ? 'للمشروع' : 'per project'}</span>
                  <span className="mx-2 text-sm font-medium text-slate-400 dark:text-slate-500">{isAr ? 'أو' : 'or'}</span>
                  $15
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400"> / {isAr ? 'بالشهر' : 'per month'}</span>
                </p>
                <ul className="mt-5 space-y-2 text-sm text-slate-500 dark:text-slate-400 flex-1">
                  <li>{isAr ? 'كل اللي في الخطة المجانية' : 'Everything in Free'}</li>
                  <li>{isAr ? 'أكتر من بورتفوليو واحد' : 'More than one portfolio'}</li>
                  <li>{isAr ? 'دومين خاص بالبورتفوليو' : 'A custom domain for your portfolio'}</li>
                </ul>
                <ComingSoonButton
                  className="mt-6"
                  label={isAr ? 'قريباً' : 'Coming soon'}
                  hint={isAr ? 'الاشتراك لسه مش متاح — هيفتح قريباً' : 'Subscriptions are not open yet — coming soon'}
                >
                  {isAr ? 'اشترك' : 'Subscribe'}
                </ComingSoonButton>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="border-t border-slate-200 dark:border-slate-800 py-16 bg-slate-50/70 dark:bg-slate-900/40">
          <div className="max-w-3xl mx-auto px-6 text-center">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              {isAr ? 'جاهز لإطلاق بورتفوليوك الاحترافي؟' : 'Ready to publish your developer portfolio?'}
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
              {isAr
                ? 'أنشئ حسابك عبر البريد أو Google أو GitHub وأطلق رابط البورتفوليو الخاص بك الآن.'
                : 'Create an account with Email, Google, or GitHub and launch your public portfolio URL today.'}
            </p>
            <div className="mt-7 flex items-center justify-center gap-4">
              <Link
                to={workspaceHref}
                className="px-6 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
              >
                {user ? (isAr ? 'فتح لوحة التحكم' : 'Open Dashboard') : (isAr ? 'إنشاء حساب مجاني' : 'Create Free Account')}
              </Link>
              <Link
                to={accountHref}
                className="px-5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-white dark:hover:bg-slate-900 transition-colors whitespace-nowrap"
              >
                {isAr ? 'تسجيل الدخول' : 'Sign In'}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-slate-900 dark:text-slate-100">PortfolioGenie</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to={accountHref} className="hover:text-slate-900 dark:hover:text-white">
              {isAr ? 'تسجيل الدخول' : 'Login'}
            </Link>
            <Link to={workspaceHref} className="hover:text-slate-900 dark:hover:text-white">
              {isAr ? 'إنشاء حساب' : 'Sign Up'}
            </Link>
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'عربي' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? (isAr ? 'فاتح' : 'Light') : (isAr ? 'داكن' : 'Dark')}</span>
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 mt-6 text-center text-[11px] text-slate-400 dark:text-slate-500">
          {isAr
            ? '© 2026 Amr Bahaa Hamouda. جميع الحقوق محفوظة.'
            : '© 2026 Amr Bahaa Hamouda. All rights reserved.'}
        </div>
      </footer>
    </div>
  );
}


