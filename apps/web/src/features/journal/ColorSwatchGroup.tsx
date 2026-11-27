import { Check } from 'lucide-react';
import { BOOKMARK_COLORS, type BookmarkColor } from '@game-journal/contracts';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';

interface ColorSwatchGroupProps {
  /** Groups the radios, so it must be different for every group on the page. */
  name: string;
  value: BookmarkColor;
  onChange: (color: BookmarkColor) => void;
}

/**
 * The colours of a bookmark as round swatches. Like `ChipGroup`, it is a group of native radios:
 * one tab stop, arrow keys to move, and each colour announced by its name. The chosen one has a
 * check and a ring, so colour is never the only clue.
 */
export function ColorSwatchGroup({ name, value, onChange }: ColorSwatchGroupProps) {
  const t = useT();
  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-semibold">{t('book.bookmarks.color')}</legend>
      <div className="flex flex-wrap gap-2">
        {BOOKMARK_COLORS.map((color) => {
          const checked = color === value;
          const label = t(`book.bookmarks.colors.${color}`);
          return (
            <label
              key={color}
              title={label}
              className={cx(
                `bookmark--${color}`,
                'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-(--bookmark-color) text-paper has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-orange-deep',
                checked && 'ring-2 ring-cocoa ring-offset-2 ring-offset-paper',
              )}
            >
              <input
                type="radio"
                name={name}
                value={color}
                checked={checked}
                onChange={() => onChange(color)}
                aria-label={label}
                className="sr-only"
              />
              {checked && <Check aria-hidden="true" size={18} strokeWidth={3} />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
