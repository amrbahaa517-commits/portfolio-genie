import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Code2,
  CreditCard,
  Eye,
  FilePlus2,
  FolderGit2,
  Github,
  Languages,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Moon,
  Palette,
  Settings,
  Sun,
  UserCircle,
  Wand2,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';

interface DashboardLayoutProps {
  title: string;
  breadcrumb?: string;
  actions?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/dashboard', labelEn: 'Overview', labelAr: 'نظرة عامة', icon: LayoutDashboard, end: true },
  { to: '/dashboard/portfolios', labelEn: 'My Portfolios', labelAr: 'بورتفوليوّاتي', icon: Layers, end: false },
  { to: '/dashboard/generate', labelEn: 'Generate Portfolio', labelAr: 'إنشاء البورتفوليو', icon: Wand2, end: false },
  { to: '/dashboard/start', labelEn: 'Start from Scratch', labelAr: 'ابدأ من الصفر', icon: FilePlus2, end: false },
  { to: '/dashboard/profile', labelEn: 'Profile Editor', labelAr: 'تعديل الملف', icon: UserCircle, end: false },
  { to: '/dashboard/skills', labelEn: 'Skills Manager', labelAr: 'المهارات', icon: Code2, end: false },
  { to: '/dashboard/projects', labelEn: 'Projects', labelAr: 'المشاريع', icon: FolderGit2, end: false },
  { to: '/dashboard/ai', labelEn: 'Writing Assistant', labelAr: 'مساعد الكتابة', icon: Bot, end: false },
  { to: '/dashboard/github', labelEn: 'GitHub Import', labelAr: 'استيراد GitHub', icon: Github, end: false },
  { to: '/dashboard/templates', labelEn: 'Templates', labelAr: 'القوالب', icon: LayoutTemplate, end: false },
  { to: '/dashboard/customize', labelEn: 'Customize', labelAr: 'التخصيص', icon: Palette, end: false },
  { to: '/dashboard/preview', labelEn: 'Live Preview', labelAr: 'المعاينة المباشرة', icon: Eye, end: false },
  { to: '/dashboard/plans', labelEn: 'Plans', labelAr: 'الخطط', icon: CreditCard, end: false },
  { to: '/dashboard/settings', labelEn: 'Settings', labelAr: 'الإعدادات', icon: Settings, end: false },
];

export function DashboardLayout({ title, breadcrumb, actions, children }: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, isRtl, toggleLanguage } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    await logout();
    navigate('/login');
  };

  // Sign out and land on the login form so another account can be used right away.
  const handleSwitchAccount = async () => {
    setAccountMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (location.pathname !== '/dashboard') {
      navigate('/dashboard');
    } else {
      navigate('/');
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div>
        <Link
          to="/"
          className="flex items-center gap-2.5 px-3 py-2 text-lg font-bold tracking-tight text-slate-900 dark:text-white font-display whitespace-nowrap"
        >
          <BrandLogo size={30} />
          <span>PortfolioGenie</span>
        </Link>

        <nav className="mt-6 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{language === 'ar' ? item.labelAr : item.labelEn}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div className="px-3 py-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
            {user?.fullName || 'Developer'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{language === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800 h-full overflow-y-auto z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute top-4 end-4 p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleBack}
              aria-label={language === 'ar' ? 'رجوع' : 'Go back'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline sm:inline">{language === 'ar' ? 'رجوع' : 'Back'}</span>
            </button>

            <div className="min-w-0">
              {breadcrumb && (
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  {breadcrumb}
                </p>
              )}
              <h1 className="text-base sm:text-xl font-semibold tracking-tight truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-label={language === 'ar' ? 'حسابك' : 'Your account'}
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <UserCircle className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline max-w-[160px] truncate" data-testid="header-account-email">
                  {user?.email}
                </span>
              </button>
              {accountMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setAccountMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute end-0 mt-2 w-64 z-50 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-2"
                  >
                    <div className="px-3 py-2">
                      <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {language === 'ar' ? 'أنت داخل بحساب' : 'Signed in as'}
                      </p>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
                        {user?.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSwitchAccount}
                      className="flex items-center gap-2.5 w-full px-3 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <UserCircle className="w-4 h-4 shrink-0" />
                      <span>{language === 'ar' ? 'الدخول بحساب آخر' : 'Sign in with another account'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex items-center gap-2.5 w-full px-3 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>{language === 'ar' ? 'تسجيل الخروج' : 'Sign out'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label="Switch language"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'عربي' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 sm:p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {actions && (
            <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/80">
              {actions}
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto min-w-0">{children}</main>
      </div>
    </div>
  );
}



