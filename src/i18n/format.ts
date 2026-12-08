import type { LocaleCode } from './types';

function intlLocale(locale: LocaleCode): string {
  return locale === 'hi' ? 'hi-IN' : 'en-IN';
}

export function formatRupeesFromPaise(paise: number, locale: LocaleCode = 'en'): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat(intlLocale(locale), {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatRupees(rupees: number, locale: LocaleCode = 'en'): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatIstDate(
  utcIsoOrDate: string | Date,
  locale: LocaleCode = 'en',
  opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string {
  const dt = typeof utcIsoOrDate === 'string' ? new Date(utcIsoOrDate) : utcIsoOrDate;
  if (Number.isNaN(dt.getTime())) return String(utcIsoOrDate);
  return new Intl.DateTimeFormat(intlLocale(locale), {
    ...opts,
    timeZone: 'Asia/Kolkata',
  }).format(dt);
}
