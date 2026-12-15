import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { applyLanguage, startAutoTranslate, stopAutoTranslate } from '../lib/domI18n';
import { setApiLanguage } from '../lib/api.ts';

export type AppLanguage = 'en' | 'ar';

interface LanguageContextValue {
  language: AppLanguage;
  isRtl: boolean;
  setLanguage: (lang: AppLanguage) => void;
  /** Switch the language for the current screen only; the saved preference is kept. */
  setLanguageTransient: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = 'portfoliogenie_lang';

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  });

  // The language the person chose, kept apart from what a page is showing right
  // now. A public portfolio or CV takes the page over in its own language; that
  // must never become the saved app language, or reading someone's CV leaves the
  // owner's dashboard in English for good.
  const preferredLanguage = useRef<AppLanguage>(language);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, preferredLanguage.current);
    } catch {
      // Ignore storage restrictions
    }
    setApiLanguage(language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    applyLanguage(language);
    if (language === 'ar') {
      startAutoTranslate();
    } else {
      stopAutoTranslate();
    }
    return () => {
      stopAutoTranslate();
    };
  }, [language]);

  const setLanguage = (lang: AppLanguage) => {
    preferredLanguage.current = lang;
    setLanguageState(lang);
  };
  const setLanguageTransient = (lang: AppLanguage) => setLanguageState(lang);
  const toggleLanguage = () => {
    const next: AppLanguage = language === 'en' ? 'ar' : 'en';
    preferredLanguage.current = next;
    setLanguageState(next);
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        isRtl: language === 'ar',
        setLanguage,
        setLanguageTransient,
        toggleLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
