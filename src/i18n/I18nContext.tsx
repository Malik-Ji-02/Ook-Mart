import React, { createContext, useContext, useState } from 'react';
import enDict from './en.json';
import hiDict from './hi.json';
import { formatIstDate, formatRupees, formatRupeesFromPaise } from './format';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  type LocaleCode,
  type TranslationParams,
} from './types';

export type TranslationKey = keyof typeof enDict;

const DICTS: Record<LocaleCode, Record<string, string>> = {
  en: enDict,
  hi: hiDict,
};

export function normalizeLocale(raw: string | null | undefined): LocaleCode {
  if (!raw) return DEFAULT_LOCALE;
  const lower = raw.trim().toLowerCase();
  if (lower === 'hi' || lower.startsWith('hi-') || lower.startsWith('hi_')) {
    return 'hi';
  }
  return 'en';
}

export function detectInitialLocale(): LocaleCode {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === 'en' || saved === 'hi') {
        return saved;
      }
      if (typeof navigator !== 'undefined' && navigator.language) {
        return normalizeLocale(navigator.language);
      }
    } catch {
      // ignore storage access issues
    }
  }
  return DEFAULT_LOCALE;
}

export function translate(
  locale: LocaleCode,
  key: TranslationKey,
  params?: TranslationParams,
  dicts: Record<LocaleCode, Record<string, string>> = DICTS,
): string {
  const targetDict = dicts[locale] || {};
  const fallbackDict = dicts.en || {};
  let template = targetDict[key];
  if (typeof template !== 'string' || template.length === 0) {
    template = fallbackDict[key];
  }
  if (typeof template !== 'string' || template.length === 0) {
    return String(key);
  }
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_m, pName: string) =>
    params[pName] !== undefined ? String(params[pName]) : `{{${pName}}}`,
  );
}

export interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (next: LocaleCode) => void;
  toggleLocale: () => LocaleCode;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  formatRupees: (rupees: number) => string;
  formatRupeesFromPaise: (paise: number) => string;
  formatPaise: (paise: number) => string;
  formatIstDate: (dt: string | Date, opts?: Intl.DateTimeFormatOptions) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  toggleLocale: () => DEFAULT_LOCALE,
  t: (key, params) => translate(DEFAULT_LOCALE, key, params),
  formatRupees: (r) => formatRupees(r, DEFAULT_LOCALE),
  formatRupeesFromPaise: (p) => formatRupeesFromPaise(p, DEFAULT_LOCALE),
  formatPaise: (p) => formatRupeesFromPaise(p, DEFAULT_LOCALE),
  formatIstDate: (d, opts) => formatIstDate(d, DEFAULT_LOCALE, opts),
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(() => detectInitialLocale());

  const setLocale = (next: LocaleCode) => {
    const clean = normalizeLocale(next);
    setLocaleState(clean);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, clean);
      } catch {
        // ignore storage errors
      }
      if (typeof document !== 'undefined') {
        document.documentElement.lang = clean === 'hi' ? 'hi' : 'en';
      }
    }
  };

  const toggleLocale = (): LocaleCode => {
    const next: LocaleCode = locale === 'en' ? 'hi' : 'en';
    setLocale(next);
    return next;
  };

  const value: I18nContextValue = {
    locale,
    setLocale,
    toggleLocale,
    t: (key, params) => translate(locale, key, params),
    formatRupees: (rupees) => formatRupees(rupees, locale),
    formatRupeesFromPaise: (paise) => formatRupeesFromPaise(paise, locale),
    formatPaise: (paise) => formatRupeesFromPaise(paise, locale),
    formatIstDate: (dt, opts) => formatIstDate(dt, locale, opts),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
