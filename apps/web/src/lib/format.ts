import type { Locale, ReleaseDate } from '@game-journal/contracts';
import { getLocale, LOCALE_TAGS, t } from './i18n';

const dateFormats = new Map<Locale, Intl.DateTimeFormat>();
const numberFormats = new Map<Locale, Intl.NumberFormat>();
const releaseDayFormats = new Map<Locale, Intl.DateTimeFormat>();
const releaseMonthFormats = new Map<Locale, Intl.DateTimeFormat>();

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

/** A release date with as much of it as is known: "24 de febrero de 2017", "T3 2027", "2027". */
export function formatReleaseDate({ date, precision }: ReleaseDate): string {
  const day = new Date(`${date}T00:00:00.000Z`);
  const year = day.getUTCFullYear();
  if (precision === 'year') return String(year);
  if (precision === 'quarter') {
    return t('format.quarter', { quarter: Math.floor(day.getUTCMonth() / 3) + 1, year });
  }
  const [cache, parts] =
    precision === 'month'
      ? [releaseMonthFormats, { month: 'long', year: 'numeric' } as const]
      : [releaseDayFormats, { day: 'numeric', month: 'long', year: 'numeric' } as const];
  return cached(cache, (tag) => new Intl.DateTimeFormat(tag, { ...parts, timeZone: 'UTC' })).format(
    day,
  );
}

/** A duration in seconds as whole hours, at least one: "27 h". */
export function formatHours(seconds: number): string {
  return t('format.hours', { hours: Math.max(1, Math.round(seconds / 3600)) });
}
