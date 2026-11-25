import { useEffect, useId, useRef } from 'react';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  /** The action that loses something, e.g. "Descartar los cambios". */
  confirmLabel: string;
  /** The safe way out, e.g. "Seguir escribiendo". It gets the focus when the dialog opens. */
  cancelLabel: string;
  onConfirm: () => void;
  /** Called by the cancel button and by Escape. */
  onCancel: () => void;
  /** The action deletes something: its button is drawn as a danger button. */
  destructive?: boolean;
  /**
   * The action is running. Confirming again does nothing and neither does cancelling, because there
   * is nothing to go back to; the buttons stay focusable, so the focus is not lost.
   */
  busy?: boolean;
}

/**
 * A modal question with a native `<dialog>`: the browser keeps the focus inside, makes the rest of
 * the page inert and closes it with Escape. The focus starts on the safe button and goes back to
 * where it was when the dialog closes.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  destructive = false,
  busy = false,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    // Not `autoFocus`: it would move the focus before `origin` is known, and the browser would
    // otherwise focus the first button, which is the one that loses something.
    dialog.querySelector<HTMLElement>('[data-safe-choice]')?.focus();
    return () => {
      if (origin?.isConnected) origin.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      // Escape: keep React in charge of closing instead of letting the browser do it.
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[min(92vw,26rem)] rounded-card bg-paper p-6 text-cocoa shadow-paper-lift backdrop:bg-cocoa/50"
    >
      <h2 id={titleId} className="font-display text-xl">
        {title}
      </h2>
      <p id={descriptionId} className="mt-2 text-cocoa-soft">
        {description}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button
          variant={destructive ? 'danger' : 'secondary'}
          aria-disabled={busy}
          onClick={() => {
            if (!busy) onConfirm();
          }}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        >
          {confirmLabel}
        </Button>
        <Button
          data-safe-choice=""
          aria-disabled={busy}
          onClick={() => {
            if (!busy) onCancel();
          }}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        >
          {cancelLabel}
        </Button>
      </div>
    </dialog>
  );
}
