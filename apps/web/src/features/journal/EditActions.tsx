import { Button } from '@/components/ui/Button';
import { useT } from '@/lib/i18n';

interface EditActionsProps {
  saving: boolean;
  /** The last save failed for a reason that is not a field: what was written is kept. */
  saveFailed: boolean;
  onSave: () => void;
  onDiscard: () => void;
}

/**
 * "Guardar entrada" and "Descartar", under the book so they are within reach from either page.
 * While saving the button says so and ignores presses, so a double click saves once.
 */
export function EditActions({ saving, saveFailed, onSave, onDiscard }: EditActionsProps) {
  const t = useT();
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
          aria-disabled={saving}
          onClick={() => !saving && onSave()}
          className="aria-disabled:cursor-wait aria-disabled:opacity-60"
        >
          {saving ? t('book.edit.saving') : t('book.edit.save')}
        </Button>
      </div>
    </div>
  );
}
