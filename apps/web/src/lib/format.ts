import type { Locale } from '@game-journal/contracts';
import { getLocale, LOCALE_TAGS, t } from './i18n';

const dateFormats = new Map<Locale, Intl.DateTimeFormat>();
const numberFormats = new Map<Locale, Intl.NumberFormat>();

function cached<T>(cache: Map<Locale, T>, create: (tag: string) => T): T {
  const locale = getLocale();
  let format = cache.get(locale);
  if (!format) {
    format = create(LOCALE_TAGS[locale]);
    cache.set(locale, format);
  }
  return format;
}

/**
 * Formats an ISO date in the active language, e.g. "28 oct 2026" (UTC, so the result doesn't
 * depend on the viewer's timezone).
 */
export function formatDate(iso: string): string {
  return cached(
    dateFormats,
    (tag) =>
      new Intl.DateTimeFormat(tag, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }),
  ).format(new Date(iso));
}

/** Formats minutes as "5 min", "3 h" or "2 h 30 min". */
export function formatPlaytime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.round(totalMinutes % 60);
  if (hours === 0) return t('format.minutes', { minutes });
  if (minutes === 0) return t('format.hours', { hours });
  return t('format.hoursMinutes', { hours, minutes });
}

export function formatDecimal(value: number): string {
  return cached(
    numberFormats,
    (tag) => new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }),
  ).format(value);
}
