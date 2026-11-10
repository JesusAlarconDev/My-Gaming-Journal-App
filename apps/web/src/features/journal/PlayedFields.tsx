import { useId } from 'react';
import { MINUTES_MAX, type EntryDraft } from '@/lib/entryDraft';
import { useT } from '@/lib/i18n';
import { FieldError } from './FieldError';

export type PlayedValues = Pick<EntryDraft, 'startedAt' | 'completedAt' | 'hours' | 'minutes'>;
export type PlayedField = keyof PlayedValues;

interface PlayedFieldsProps {
  values: PlayedValues;
  /** The errors, already translated, by field. */
  errors: Partial<Record<PlayedField, string>>;
  /** The last day a date may be: today, as `YYYY-MM-DD`. */
  max: string;
  onChange: (field: PlayedField, value: string) => void;
}

interface FieldProps {
  label: string;
  error?: string;
  children: (props: {
    id: string;
    'aria-invalid'?: true;
    'aria-describedby'?: string;
  }) => React.ReactNode;
}

function Field({ label, error, children }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? errorId : undefined,
      })}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

/**
 * When the player started and finished the game, and for how long they played. All optional: the
 * days are native date fields that cannot go past today, and the time is hours plus minutes.
 */
export function PlayedFields({ values, errors, max, onChange }: PlayedFieldsProps) {
  const t = useT();

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('book.fields.startedAt')} error={errors.startedAt}>
          {(field) => (
            <input
              {...field}
              type="date"
              max={max}
              value={values.startedAt}
              onChange={(event) => onChange('startedAt', event.target.value)}
              className="book-field min-h-11"
            />
          )}
        </Field>
        <Field label={t('book.fields.completedAt')} error={errors.completedAt}>
          {(field) => (
            <input
              {...field}
              type="date"
              max={max}
              value={values.completedAt}
              onChange={(event) => onChange('completedAt', event.target.value)}
              className="book-field min-h-11"
            />
          )}
        </Field>
      </div>
      <fieldset className="min-w-0 border-0 p-0">
        <legend className="mb-1 p-0 text-sm font-semibold">{t('book.fields.playtime')}</legend>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('book.fields.hours')} error={errors.hours}>
            {(field) => (
              <input
                {...field}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={values.hours}
                onChange={(event) => onChange('hours', event.target.value)}
                className="book-field min-h-11"
              />
            )}
          </Field>
          <Field label={t('book.fields.minutes')} error={errors.minutes}>
            {(field) => (
              <input
                {...field}
                type="number"
                inputMode="numeric"
                min={0}
                max={MINUTES_MAX}
                step={1}
                value={values.minutes}
                onChange={(event) => onChange('minutes', event.target.value)}
                className="book-field min-h-11"
              />
            )}
          </Field>
        </div>
      </fieldset>
    </div>
  );
}
