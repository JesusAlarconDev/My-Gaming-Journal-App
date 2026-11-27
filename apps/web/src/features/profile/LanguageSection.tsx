import { LOCALES, type Locale } from '@game-journal/contracts';
import { useState } from 'react';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { useLocale } from '@/hooks/useLocale';
import { LOCALE_NAMES, useT } from '@/lib/i18n';

const OPTIONS = LOCALES.map((value) => ({ value, label: LOCALE_NAMES[value], lang: value }));

type Result = 'changed' | 'error' | null;

/** Where the player chooses the language of the app. It changes at once and is saved. */
export function LanguageSection() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const [result, setResult] = useState<Result>(null);

  const choose = (next: Locale) => {
    setResult(null);
    setLocale(next).then(
      () => setResult('changed'),
      () => setResult('error'),
    );
  };

  return (
    <section aria-labelledby="profile-language-title">
      <h2 id="profile-language-title" className="mb-4 font-display text-2xl">
        {t('profile.language.title')}
      </h2>
      <ChipGroup
        name="language"
        legend={t('profile.language.legend')}
        options={OPTIONS}
        value={locale}
        onChange={choose}
      />
      {/* Always there, so the change is announced; it is said in the new language. */}
      <p aria-live="polite" className="mt-3 text-sm text-cocoa-soft">
        {result === 'changed' ? t('profile.language.changed') : ''}
      </p>
      {result === 'error' && (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-deep">
          {t('profile.language.error')}
        </p>
      )}
    </section>
  );
}
