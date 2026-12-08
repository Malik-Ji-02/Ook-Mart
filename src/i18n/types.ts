export type LocaleCode = 'en' | 'hi';

export const SUPPORTED_LOCALES: readonly LocaleCode[] = ['en', 'hi'] as const;
export const DEFAULT_LOCALE: LocaleCode = 'en';
export const LOCALE_STORAGE_KEY = 'ook_locale';

export type TranslationParams = Record<string, string | number>;
