import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Languages, Moon, Sun } from 'lucide-react';
import { OAuthButton } from '../components/OAuthButtons.tsx';
import { AuthCheckingScreen, SessionRetryScreen, SignedInAccountScreen } from '../components/AuthScreens.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';

export function SignUpPage() {
  const { user, loading, status, retrySession, registerWithEmail, refreshSession, providersStatus, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, isRtl, toggleLanguage } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fromParam = (location.state as { from?: unknown } | null)?.from;
  const destination =
    typeof fromParam === 'string' && fromParam.startsWith('/dashboard') ? fromParam : '/dashboard';

  // While the session is still being checked, show neither the form nor a
  // redirect: a signed-in person must never land on "create account".
  if (loading) {
    return <AuthCheckingScreen />;
  }

  if (status === 'unreachable') {
    return <SessionRetryScreen onRetry={retrySession} />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError(
        language === 'ar'
          ? 'كلمة المرور لازم ٨ حروف على الأقل.'
          : 'Password must be at least 8 characters long.',
      );
      return;
    }
    setSubmitting(true);
    try {
      await registerWithEmail(fullName, email, password);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : language === 'ar' ? 'مش قادرين نعمل الحساب.' : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  // Opening /signup while signed in must not bounce into the dashboard either:
  // show the account that is signed in and let the person switch deliberately.
  const handleSwitchAccount = async () => {
    await logout();
  };

  const handleOAuthSuccess = async () => {
    const authed = await refreshSession();
    if (authed) {
      navigate(destination, { replace: true });
    } else {
      setError(
        language === 'ar'
          ? 'تم الدخول، بس مش قادرين نتأكد من الجلسة. اسمح بالكوكيز وجرّب تاني.'
          : 'Authentication completed, but session could not be verified. Please allow third-party cookies or try again.',
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer shrink-0"
          >
            {isRtl ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{language === 'ar' ? 'رجوع' : 'Back'}</span>
          </button>
          <Link to="/" className="text-base sm:text-lg font-bold tracking-tight font-display truncate">
            PortfolioGenie
          </Link>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {!user && (
            <Link to="/login" className="text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap">
              {language === 'ar' ? 'تسجيل الدخول' : 'Sign in'}
            </Link>
          )}
          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{language === 'en' ? 'عربي' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        {user ? (
          <SignedInAccountScreen
            email={user.email}
            fullName={user.fullName}
            onContinue={() => navigate(destination, { replace: true })}
            onSwitchAccount={handleSwitchAccount}
            continueLabel={language === 'ar' ? 'الرجوع إلى لوحة التحكم' : 'Back to dashboard'}
          />
        ) : (
        <div dir={isRtl ? 'rtl' : 'ltr'} className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {language === 'ar' ? 'أنشئ حسابك في PortfolioGenie' : 'Create your portfolio account'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {language === 'ar'
              ? 'مجاني للأبد. ابدأ فوراً عبر Google أو GitHub أو البريد الإلكتروني.'
              : 'Free forever. Start instantly with Google, GitHub, or email.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-6 space-y-3">
            <OAuthButton
              provider="google"
              mode="login"
              onSuccess={handleOAuthSuccess}
              onError={setError}
            />
            <OAuthButton
              provider="github"
              mode="login"
              onSuccess={handleOAuthSuccess}
              onError={setError}
            />
            {(!providersStatus.googleConfigured || !providersStatus.githubConfigured) && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'ar'
                  ? 'استخدام Google أو GitHub ينشئ حسابك ويسجل دخولك تلقائياً.'
                  : 'Using Google or GitHub automatically creates your account and signs you in.'}
              </p>
            )}
          </div>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'ar' ? 'أو أنشئ حساباً بالبريد الإلكتروني' : 'or register with email'}
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="signup-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {language === 'ar' ? 'الاسم الكامل' : 'Full Name'}
              </label>
              <input
                id="signup-name"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={language === 'ar' ? 'اسمك هنا' : 'Your Name'}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {language === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {language === 'ar' ? 'كلمة المرور (8 أحرف على الأقل)' : 'Password (min. 8 characters)'}
              </label>
              <input
                id="signup-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={language === 'ar' ? 'أنشئ كلمة مرور قوية' : 'Create a strong password'}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? language === 'ar'
                  ? 'جاري إنشاء الحساب...'
                  : 'Creating account...'
                : language === 'ar'
                  ? 'إنشاء حساب مجاني'
                  : 'Create Free Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            {language === 'ar' ? 'لديك حساب بالفعل؟ ' : 'Already have an account? '}
            <Link to="/login" className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              {language === 'ar' ? 'تسجيل الدخول' : 'Sign in'}
            </Link>
          </p>
        </div>
        )}
      </main>
    </div>
  );
}
