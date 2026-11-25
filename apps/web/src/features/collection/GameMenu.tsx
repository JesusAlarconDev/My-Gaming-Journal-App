import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Ellipsis, Trash2 } from 'lucide-react';
import { useT } from '@/lib/i18n';

interface GameMenuProps {
  /** The title of the game, for the accessible name of the button. */
  title: string;
  onDelete: () => void;
}

/**
 * The "⋯" button of a game card and its menu, which for now has one option: delete the game.
 * Enter, Space and the down arrow open it and put the focus on the first option; the arrows move
 * between options; Escape closes it and gives the focus back to the button; Tab, a click outside
 * or the focus going anywhere else close it too. Choosing an option closes it and leaves the focus
 * on the button, which is where a dialog opened from it will return it.
 */
export function GameMenu({ title, onDelete }: GameMenuProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // On opening, the focus goes to the first option.
  useEffect(() => {
    if (open) containerRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  // A press anywhere else closes the menu. Opening another menu is such a press.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const items = () =>
    Array.from(containerRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  const onButtonKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close(true);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const all = items();
    const index = all.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      all[(index + 1) % all.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      all[(index - 1 + all.length) % all.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      all[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      all[all.length - 1]?.focus();
    }
  };

  const choose = () => {
    close(true);
    onDelete();
  };

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(event) => {
        // The focus went somewhere outside the menu (Tab, another menu…): close it.
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={t('collection.remove.menuFor', { title })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={onButtonKeyDown}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-paper text-cocoa shadow-paper transition-colors hover:bg-cream"
      >
        <Ellipsis aria-hidden="true" size={22} strokeWidth={2.5} />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label={t('collection.remove.menuFor', { title })}
          onKeyDown={onMenuKeyDown}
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
