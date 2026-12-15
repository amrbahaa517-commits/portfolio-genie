import { useEffect } from 'react';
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
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {language === 'ar' ? 'السيرفر مش راضي يرد' : 'The server did not answer'}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {language === 'ar'
            ? 'جلستك لسه زي ما هي. جرّب تاني بعد لحظة.'
            : 'Your session is untouched. Try again in a moment.'}
        </p>
        <button
          type="button"
          onClick={() => {
            void onRetry();
          }}
          className="mt-5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
        >
          {language === 'ar' ? 'حاول تاني' : 'Try again'}
        </button>
      </div>
    </div>
  );
}
