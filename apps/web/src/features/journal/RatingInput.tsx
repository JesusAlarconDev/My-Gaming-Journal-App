import { useRef } from 'react';
import { Star } from 'lucide-react';
import type { Rating } from '@game-journal/contracts';
import { starOffsets } from '@/lib/book';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';
import { STAR_PATH } from './HandDrawnStars';

const RATINGS: readonly Rating[] = [1, 2, 3, 4, 5];

interface RatingInputProps {
  /** Groups the five radios, so it must be different for every rating on the page. */
  name: string;
  legend: string;
  value?: Rating;
  onChange: (value: Rating | undefined) => void;
  /** `sticker` is the big hand-drawn rating of the first page; `mini` is a category on the second. */
  variant?: 'sticker' | 'mini';
  /** Keeps the legend for assistive technology only, when the stars speak for themselves. */
  hideLegend?: boolean;
  className?: string;
}

/**
 * A 1 to 5 rating as a group of radio buttons: the browser gives it one tab stop, the arrow keys
 * and the announcement "N de 5 estrellas", and the stars are only what is drawn for each radio.
 * Stars up to the chosen one are filled. A radio cannot be unchecked, so "Quitar valoración"
 * clears it, and the focus goes back to the group instead of being lost with the button.
 */
export function RatingInput({
  name,
  legend,
  value,
  onChange,
  variant = 'mini',
  hideLegend = false,
  className,
}: RatingInputProps) {
  const t = useT();
  const groupRef = useRef<HTMLFieldSetElement>(null);

  const clear = () => {
    onChange(undefined);
    groupRef.current?.querySelector('input')?.focus();
  };

  return (
    <fieldset ref={groupRef} className={cx('min-w-0 border-0 p-0', className)}>
      <legend className={cx('p-0 text-sm font-semibold', hideLegend && 'sr-only')}>{legend}</legend>
      <div className={cx('flex items-center', variant === 'sticker' ? 'gap-1' : 'gap-0')}>
        {RATINGS.map((n, index) => {
          const filled = value !== undefined && n <= value;
          const offset = starOffsets[index]!;
          return (
            <label key={n} className="book-star-option relative cursor-pointer">
              <input
                type="radio"
                name={name}
                value={n}
                checked={value === n}
                onChange={() => onChange(n)}
                aria-label={t('rating.label', { value: n })}
                className="sr-only"
              />
              <span className="book-star-option__face block">
                {variant === 'sticker' ? (
                  <svg
                    aria-hidden="true"
                    viewBox="-16 -16 32 32"
                    data-filled={filled}
                    className="h-11 w-11 overflow-visible drop-shadow-[0_1.5px_1.5px_rgb(59_35_22/0.35)] sm:h-14 sm:w-14"
                    style={{ translate: `0 ${offset.y * 0.6}px`, rotate: `${offset.rotate}deg` }}
                  >
                    <path
                      d={STAR_PATH}
                      strokeWidth={4}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      paintOrder="stroke"
                      className={
                        filled ? 'fill-gold stroke-white' : 'fill-star-off stroke-star-off'
                      }
                    />
                  </svg>
                ) : (
                  <Star
                    aria-hidden="true"
                    data-filled={filled}
                    size={22}
                    strokeWidth={2}
                    className={cx(
                      'm-1.5',
                      filled ? 'fill-gold text-gold-deep' : 'fill-none text-star-gray',
                    )}
                  />
                )}
              </span>
            </label>
          );
        })}
        {value !== undefined && (
          <button
            type="button"
            onClick={clear}
            className="ml-2 min-h-11 px-2 text-sm text-cocoa-soft underline underline-offset-2 hover:text-cocoa"
          >
            {t('book.fields.clearRating')}
          </button>
        )}
      </div>
    </fieldset>
  );
}
