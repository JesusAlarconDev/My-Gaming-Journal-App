import { Check } from 'lucide-react';
import { cx } from '@/lib/cx';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  /** The language of the label when it is not the page's (e.g. "English" on a Spanish page). */
  lang?: string;
}

interface ChipGroupProps<T extends string> {
  /** Groups the radios, so it must be different for every group on the page. */
  name: string;
  legend: string;
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/**
 * One choice among a few, drawn as chips. It is a group of radio buttons: the browser gives it a
 * single tab stop and moves with the arrow keys, and the group and the chosen option are announced
 * without any code. The chosen chip is told apart by more than its colour: a check and a filled
 * background. The chips wrap onto new lines instead of scrolling.
 */
export function ChipGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  className,
}: ChipGroupProps<T>) {
  return (
    <fieldset className={cx('min-w-0 border-0 p-0', className)}>
      <legend className="mb-2 p-0 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            // The radio is hidden, so the focus ring is drawn on the chip that holds it.
            <label
              key={option.value}
              className={cx(
                'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-cocoa px-4 py-2 text-sm font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-orange-deep',
                checked ? 'bg-cocoa text-paper' : 'bg-paper text-cocoa hover:bg-cream',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {checked && <Check aria-hidden="true" size={16} strokeWidth={3} />}
              {option.lang ? <span lang={option.lang}>{option.label}</span> : option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
