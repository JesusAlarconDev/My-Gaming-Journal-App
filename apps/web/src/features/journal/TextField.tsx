import { useId, type Ref } from 'react';
import { useT } from '@/lib/i18n';
import { FieldError } from './FieldError';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  /** Already translated; marks the field as invalid and is read with it. */
  error?: string;
  rows?: number;
  ref?: Ref<HTMLTextAreaElement>;
  className?: string;
}

/** The counter appears only when the text gets close to the limit, so it never nags. */
function isNearLimit(length: number, maxLength: number): boolean {
  return maxLength - length <= Math.ceil(maxLength * 0.1);
}

/**
 * A text area that looks like ruled paper. The label is a real `<label>`, the limit is enforced by
 * the browser and announced through a counter once it is near, and an error is tied to the field.
 */
export function TextField({
  label,
  value,
  onChange,
  maxLength,
  error,
  rows = 5,
  ref,
  className,
}: TextFieldProps) {
  const t = useT();
  const id = useId();
  const counterId = `${id}-counter`;
  const errorId = `${id}-error`;
  const remaining = maxLength - value.length;
  const showCounter = isNearLimit(value.length, maxLength);
  const describedBy = [error ? errorId : null, showCounter ? counterId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-display text-lg">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="book-field book-field--lines"
      />
      {showCounter && (
        <p id={counterId} className="mt-1 text-sm text-cocoa-soft">
          {t('book.fields.charactersLeft', { count: remaining })}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
