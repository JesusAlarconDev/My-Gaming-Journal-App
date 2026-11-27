import { LOCALES } from '@game-journal/contracts';
import { formatDate, formatDecimal, formatPlaytime } from './format';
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
