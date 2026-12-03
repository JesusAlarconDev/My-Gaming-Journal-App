import { useRef } from 'react';
import { Star, X } from 'lucide-react';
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
 * Stars up to the chosen one are filled. A radio cannot be unchecked, so a small cross ("Quitar
 * valoración") clears it, and the focus goes back to the group instead of being lost with the button.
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

  // A small grey cross level with the legend: it takes no width from the stars.
  const cross = value !== undefined && (
    <button
      type="button"
      onClick={clear}
      aria-label={t('book.fields.clearRating')}
      className={cx(
        'absolute inline-flex size-8 items-center justify-center rounded-full text-cocoa-soft hover:bg-cocoa/10 hover:text-cocoa',
        // Never over a star: the big version, whose stars fill the row, goes above their right end.
        variant === 'mini' ? '-top-3 left-[calc(100%+5px)]' : '-top-8 right-0',
      )}
    >
      <X aria-hidden="true" size={16} strokeWidth={2.5} />
    </button>
  );

  return (
    <fieldset
      ref={groupRef}
      // The small version is as wide as its stars, so the cross sits right next to them and not at
      // the far edge of the column. The big one fills the row beside the cover.
      className={cx(
        'relative min-w-0 border-0 p-0',
        variant === 'mini' && 'w-fit justify-self-start',
        className,
      )}
    >
      <legend className={cx('p-0 text-sm font-semibold', hideLegend && 'sr-only')}>{legend}</legend>
      {/* The cross of the big version is placed from here: beside the row, not inside it. */}
      <div className={cx(variant === 'sticker' && 'relative')}>
        {/* The big stars never wrap: they share the row and shrink when it is narrow. */}
        <div
          className={cx('flex items-center', variant === 'sticker' ? 'gap-1' : 'flex-wrap gap-0')}
        >
          {RATINGS.map((n, index) => {
            const filled = value !== undefined && n <= value;
            const offset = starOffsets[index]!;
            return (
              <label
                key={n}
                className={cx(
                  'book-star-option relative cursor-pointer',
                  variant === 'sticker' && 'max-w-12 min-w-0 flex-1',
                )}
              >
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
                      className="aspect-square h-auto w-full overflow-visible drop-shadow-[0_1.5px_1.5px_rgb(59_35_22/0.35)]"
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
                      size={18}
                      strokeWidth={2}
                      className={cx(
                        'm-1',
                        filled ? 'fill-gold text-gold-deep' : 'fill-none text-star-gray',
                      )}
                    />
                  )}
                </span>
              </label>
            );
          })}
        </div>
        {variant === 'sticker' && cross}
      </div>
      {variant === 'mini' && cross}
    </fieldset>
  );
}
