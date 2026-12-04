import { useId } from 'react';
import { Button } from '@/components/ui/Button';
import { useT } from '@/lib/i18n';

interface EditActionsProps {
  saving: boolean;
  /** A capture is still on its way: the entry cannot be saved yet. */
  uploading?: boolean;
  /** The last save failed for a reason that is not a field: what was written is kept. */
  saveFailed: boolean;
  onSave: () => void;
  onDiscard: () => void;
}

/**
 * "Guardar entrada" and "Descartar", under the book so they are within reach from either page.
 * While saving the button says so and ignores presses, so a double click saves once. While a
 * capture is uploading it waits too, and a note says why.
 */
export function EditActions({
  saving,
  uploading = false,
  saveFailed,
  onSave,
  onDiscard,
}: EditActionsProps) {
  const t = useT();
  const waitingId = useId();
  const blocked = saving || uploading;
  return (
    <div className="book-pencil-clear mt-4 flex flex-col items-center gap-2">
      {saveFailed && (
        <p role="alert" className="text-center font-semibold text-rose-deep">
          {t('book.edit.saveError')}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="secondary" onClick={onDiscard}>
          {t('book.edit.discard')}
        </Button>
        <Button
          aria-disabled={blocked}
          aria-describedby={uploading ? waitingId : undefined}
          onClick={() => !blocked && onSave()}
          className="aria-disabled:cursor-wait aria-disabled:opacity-60"
        >
          {saving ? t('book.edit.saving') : t('book.edit.save')}
        </Button>
      </div>
      {uploading && (
        <p id={waitingId} className="text-center text-sm text-cocoa-soft">
          {t('book.edit.waitingUploads')}
        </p>
      )}
    </div>
  );
}
