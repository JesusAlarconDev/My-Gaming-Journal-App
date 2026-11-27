import { useId } from 'react';
import { RATING_CATEGORIES, TEXT_MAX } from '@game-journal/contracts';
import { cx } from '@/lib/cx';
import { type DraftError, type DraftErrors, type EntryDraft } from '@/lib/entryDraft';
import { useT } from '@/lib/i18n';
import { PlayedFields, type PlayedField } from './PlayedFields';
import { RatingInput } from './RatingInput';
import { StatusSelect } from './StatusSelect';
import { TextField } from './TextField';

interface EditSecondPageProps {
  draft: EntryDraft;
  errors: DraftErrors;
  /** The last day a date may be: today, as `YYYY-MM-DD`. */
  today: string;
  /** The name of the game, printed as a running head when the first page is not on screen. */
  title?: string;
  showTitle?: boolean;
  onChange: <K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => void;
  className?: string;
}

/**
 * Second page of a new entry or of an entry being edited: what was liked and disliked, the four
 * category ratings, the status and when and how long the game was played. Suggested games are not
 * editable, so they are not here.
 */
export function EditSecondPage({
  draft,
  errors,
  today,
  title,
  showTitle = false,
  onChange,
  className,
}: EditSecondPageProps) {
  const t = useT();
  const ratingsId = useId();
  const message = (error?: DraftError) => (error ? t(error.key, error.params) : undefined);

  const playedErrors: Partial<Record<PlayedField, string>> = {
    startedAt: message(errors.startedAt),
    completedAt: message(errors.completedAt),
    hours: message(errors.hours),
    minutes: message(errors.minutes),
  };

  return (
    <section
      aria-label={title ? t('book.secondPage', { title }) : t('book.new.entry')}
      // Scrollable regions must be focusable so keyboard users can reach the overflowing fields.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={cx(
        'book-page book-page--second h-full space-y-5 overflow-y-auto p-5 md:p-7',
        className,
      )}
    >
      {showTitle && title && (
        <p className="font-display pr-28 text-sm break-words text-cocoa-soft">{title}</p>
      )}

      <StatusSelect
        value={draft.status}
        onChange={(value) => onChange('status', value)}
        error={message(errors.status)}
      />
      <PlayedFields
        values={draft}
        errors={playedErrors}
        max={today}
        onChange={(field, value) => onChange(field, value)}
      />

      <TextField
        label={t('book.liked')}
        value={draft.likedText}
        onChange={(value) => onChange('likedText', value)}
        maxLength={TEXT_MAX}
        error={message(errors.likedText)}
      />
      <TextField
        label={t('book.disliked')}
        value={draft.dislikedText}
        onChange={(value) => onChange('dislikedText', value)}
        maxLength={TEXT_MAX}
        error={message(errors.dislikedText)}
      />

      <section aria-labelledby={ratingsId} className="space-y-2">
        <h3 id={ratingsId} className="font-display text-lg">
          {t('book.ratings')}
        </h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 [&>*]:min-w-0">
          {RATING_CATEGORIES.map((category) => (
            <RatingInput
              key={category}
              name={`entry-${category}`}
              legend={t(`book.categories.${category}`)}
              value={draft.categoryRatings[category]}
              onChange={(value) => {
                const next = { ...draft.categoryRatings };
                if (value === undefined) delete next[category];
                else next[category] = value;
                onChange('categoryRatings', next);
              }}
              variant="mini"
            />
          ))}
        </div>
      </section>
    </section>
  );
}
