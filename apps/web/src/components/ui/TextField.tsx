import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { cx } from '@/lib/cx';

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  /** Shown under the field and read with it. */
  hint?: ReactNode;
  /** The problem of the field, read with it; the field is marked invalid. */
  error?: string;
  /** More content that describes the field (a list of requirements), by id. */
  describedBy?: string;
  ref?: Ref<HTMLInputElement>;
}

/** A labelled text input with its hint and its error, both tied to it for screen readers. */
export function TextField({
  label,
  hint,
  error,
  describedBy,
  className,
  ref,
  ...input
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const described = [hint ? hintId : undefined, describedBy, error ? errorId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={described || undefined}
        className={cx(
          'min-h-11 w-full rounded-full border bg-paper px-5 text-sm text-cocoa placeholder:text-cocoa-soft',
          error ? 'border-2 border-rose-deep' : 'border-cocoa',
        )}
        {...input}
      />
      {hint && (
        <p id={hintId} className="mt-0.5 text-xs text-cocoa-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-sm font-semibold text-rose-deep">
          {error}
        </p>
      )}
    </div>
  );
}
