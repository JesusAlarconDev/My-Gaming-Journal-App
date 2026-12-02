import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';

/**
 * A button and its menu (`role="menu"`), as the "⋯" of a game card and the account menu of the
 * header use them. Enter, Space and the down arrow open it and put the focus on the first option;
 * the arrows, Home and End move between options; Escape closes it and gives the focus back to the
 * button; Tab, a click outside or the focus going anywhere else close it too. Options are the
 * elements with `role="menuitem"` inside the container; `close(true)` after choosing one leaves
 * the focus on the button.
 */
export function useMenu() {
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

  return {
    open,
    close,
    container: {
      ref: containerRef,
      onBlur: (event: FocusEvent<HTMLDivElement>) => {
        // The focus went somewhere outside the menu (Tab, another menu…): close it.
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      },
    },
    button: {
      ref: buttonRef,
      type: 'button' as const,
      'aria-haspopup': 'menu' as const,
      'aria-expanded': open,
      'aria-controls': open ? menuId : undefined,
      onClick: () => setOpen((current) => !current),
      onKeyDown: onButtonKeyDown,
    },
    menu: {
      id: menuId,
      role: 'menu' as const,
      tabIndex: -1,
      onKeyDown: onMenuKeyDown,
    },
  };
}
