import { LOCALES } from '@game-journal/contracts';
import {
  formatDate,
  formatDecimal,
  formatHours,
  formatPlaytime,
  formatReleaseDate,
} from './format';
import { LOCALE_TAGS, setActiveLocale, translate } from './i18n';

afterEach(() => setActiveLocale('es'));

const ISO = '2026-11-26T23:30:00.000Z';

// Compared with `Intl` itself, not with fixed strings, so a different ICU version does not break it.
describe.each(LOCALES)('formats in %s', (locale) => {
  beforeEach(() => setActiveLocale(locale));
  const tag = LOCALE_TAGS[locale];

  it('formats dates in UTC', () => {
    const expected = new Intl.DateTimeFormat(tag, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(ISO));
    expect(formatDate(ISO)).toBe(expected);
  });

  it('formats decimals', () => {
    expect(formatDecimal(4.25)).toBe(
      new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(4.25),
    );
  });

  it('formats play time with the texts of the language', () => {
    expect(formatPlaytime(45)).toBe(translate(locale, 'format.minutes', { minutes: 45 }));
    expect(formatPlaytime(150)).toBe(
      translate(locale, 'format.hoursMinutes', { hours: 2, minutes: 30 }),
    );
  });
});

it('formats dates and numbers differently in each language', () => {
  const spanish = [formatDate(ISO), formatDecimal(4.5)];
  setActiveLocale('en');
  expect([formatDate(ISO), formatDecimal(4.5)]).not.toEqual(spanish);
  expect(formatDecimal(4.5)).toBe('4.5');
});

describe('formatReleaseDate and formatHours (012)', () => {
  afterEach(() => setActiveLocale('es'));

  it('shows as much of the date as is known, in each language', () => {
    const date = '2027-08-09';
    expect(formatReleaseDate({ date, precision: 'day' })).toBe('9 de agosto de 2027');
    expect(formatReleaseDate({ date, precision: 'month' })).toBe('agosto de 2027');
    expect(formatReleaseDate({ date, precision: 'quarter' })).toBe('T3 2027');
    expect(formatReleaseDate({ date, precision: 'year' })).toBe('2027');
    setActiveLocale('en');
    expect(formatReleaseDate({ date, precision: 'day' })).toBe('August 9, 2027');
    expect(formatReleaseDate({ date, precision: 'quarter' })).toBe('Q3 2027');
  });

  it('rounds a duration to whole hours, at least one', () => {
    expect(formatHours(97_200)).toBe('27 h');
    expect(formatHours(60)).toBe('1 h');
  });
});
