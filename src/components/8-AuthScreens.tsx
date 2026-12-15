import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.tsx';

/**
 * Shown while the session check is still running. It replaces the login and
 * sign-up forms during that window so a signed-in person never sees "sign in"
 * or "create account" on the way to their own workspace.
 */
export function AuthCheckingScreen() {
  const { language } = useLanguage();
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
      <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400 text-sm">
        <div className="h-8 w-8 rounded-full border-2 border-slate-200 dark:border-slate-800 border-t-blue-600 animate-spin" />
        <p>{language === 'ar' ? 'بنراجع جلستك...' : 'Checking your session...'}</p>
      </div>
    </div>
  );
}

/**
 * Shown when the session could not be checked at all (server asleep, offline,
 * gateway error). It never claims the person is signed out and never sends
 * them to the login form; it asks the server again instead.
 */
export function SessionRetryScreen({ onRetry }: { onRetry: () => void | Promise<unknown> }) {
  const { language } = useLanguage();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void onRetry();
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [onRetry]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto h-8 w-8 rounded-full border-2 border-slate-200 dark:border-slate-800 border-t-blue-600 animate-spin" />
        <h1 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
          {language === 'ar' ? 'السيرفر لسه بيصحى' : 'The server is waking up'}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {language === 'ar'
            ? 'ده بيحصل أول مرة في اليوم وبياخد كام ثانية. إحنا بنحاول لوحدنا تاني، مش محتاج تعمل حاجة.'
            : 'This can happen the first time today and takes a few seconds. We are trying again on our own, so there is nothing you need to do.'}
        </p>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-500">
          {language === 'ar' ? 'جلستك زي ما هي.' : 'Your session is untouched.'}
        </p>
        <button
          type="button"
          onClick={() => {
            void onRetry();
          }}
          className="mt-5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
        >
          {language === 'ar' ? 'جرّب دلوقتي' : 'Try now'}
        </button>
      </div>
    </div>
  );
}

/**
 * Shown at /login and /signup when the person is already signed in. It names the
 * account and offers a way back to the dashboard, and it signs out only when the
 * person explicitly asks to use another account. Nothing here redirects: a
 * signed-in person must be able to switch accounts instead of being bounced
 * into the dashboard they are already in.
 */
export function SignedInAccountScreen({
  email,
  fullName,
  onContinue,
  onSwitchAccount,
  continueLabel,
}: {
  email?: string;
  fullName?: string;
  onContinue: () => void;
  onSwitchAccount: () => void | Promise<void>;
  continueLabel?: string;
}) {
  const { language } = useLanguage();
  const [switching, setSwitching] = useState(false);
  const name = (fullName || '').trim();
  const initial = (name.charAt(0) || (email || '?').charAt(0)).toUpperCase();

  const handleSwitch = async () => {
    if (switching) return;
    setSwitching(true);
    try {
      await onSwitchAccount();
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8"
    >
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 shrink-0 rounded-full bg-blue-600 text-white flex items-center justify-center text-base font-semibold">
          {initial}
        </div>
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {language === 'ar' ? 'أنت داخل بحساب' : 'Signed in as'}
          </p>
          <p
            data-testid="signed-in-email"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-all"
          >
            {email || (language === 'ar' ? 'حسابك' : 'your account')}
          </p>
        </div>
      </div>

      <h1 className="mt-6 font-display text-2xl font-bold tracking-tight">
        {language === 'ar' ? 'انت مسجل الدخول بالفعل' : "You're already signed in"}
      </h1>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
        {language === 'ar'
          ? 'لو عايز تدخل بإيميل تاني، اضغط "الدخول بحساب آخر" وهنخرجك من الحساب ده ونعرضلك فورم الدخول.'
          : 'To use a different email, choose "Sign in with another account". You will be signed out of this one and the sign-in form will appear here.'}
      </p>

      <div className="mt-6 space-y-3">
        <button
          type="button"
          onClick={handleSwitch}
          disabled={switching}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
        >
          {switching
            ? language === 'ar'
              ? 'بنخرجك من الحساب...'
              : 'Signing out...'
            : language === 'ar'
              ? 'الدخول بحساب آخر'
              : 'Sign in with another account'}
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {continueLabel || (language === 'ar' ? 'الرجوع إلى لوحة التحكم' : 'Back to dashboard')}
        </button>
      </div>
    </div>
  );
}
