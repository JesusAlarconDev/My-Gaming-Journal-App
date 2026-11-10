import { useId, type Ref } from 'react';
import { GAME_STATUSES, type GameStatus } from '@game-journal/contracts';
import { useT } from '@/lib/i18n';
import { FieldError } from './FieldError';

interface StatusSelectProps {
  /** `undefined` shows "Elige un estado": a new entry has no status until the player picks one. */
  value?: GameStatus;
  onChange: (value: GameStatus | undefined) => void;
  /** Already translated; marks the field as invalid and is read with it. */
  error?: string;
  ref?: Ref<HTMLSelectElement>;
}

/** The status of the game as a native select, so it works the same with keyboard, touch and screen reader. */
export function StatusSelect({ value, onChange, error, ref }: StatusSelectProps) {
  const t = useT();
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-display text-lg">
        {t('book.fields.status')}
      </label>
      <select
        ref={ref}
        id={id}
        value={value ?? ''}
        onChange={(event) => onChange((event.target.value || undefined) as GameStatus | undefined)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="book-field min-h-11"
      >
        <option value="">{t('book.fields.statusPlaceholder')}</option>
        {GAME_STATUSES.map((status) => (
          <option key={status} value={status}>
            {t(`status.${status}`)}
          </option>
        ))}
      </select>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
