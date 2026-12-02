import { Ellipsis, Trash2 } from 'lucide-react';
import { useMenu } from '@/hooks/useMenu';
import { useT } from '@/lib/i18n';

interface GameMenuProps {
  /** The title of the game, for the accessible name of the button. */
  title: string;
  onDelete: () => void;
}

/**
 * The "⋯" button of a game card and its menu, which for now has one option: delete the game. It
 * behaves as every menu of the app (`useMenu`). Choosing an option closes it and leaves the focus
 * on the button, which is where a dialog opened from it will return it.
 */
export function GameMenu({ title, onDelete }: GameMenuProps) {
  const t = useT();
  const menu = useMenu();
  const label = t('collection.remove.menuFor', { title });

  const choose = () => {
    menu.close(true);
    onDelete();
  };

  return (
    <div {...menu.container} className="relative">
      <button
        {...menu.button}
        aria-label={label}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-paper text-cocoa shadow-paper transition-colors hover:bg-cream"
      >
        <Ellipsis aria-hidden="true" size={22} strokeWidth={2.5} />
      </button>
      {menu.open && (
        <div
          {...menu.menu}
          aria-label={label}
          className="absolute top-full right-0 z-10 mt-1 w-max max-w-[calc(100vw-2rem)] rounded-card bg-paper p-1 shadow-paper-lift ring-1 ring-cocoa/10"
        >
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={choose}
            className="flex min-h-11 w-full items-center gap-2 rounded px-3 text-left text-sm font-semibold text-rose-deep hover:bg-cream"
          >
            <Trash2 aria-hidden="true" size={18} strokeWidth={2.5} />
            {t('collection.remove.delete')}
          </button>
        </div>
      )}
    </div>
  );
}
