import type { JournalEntry } from '@game-journal/contracts';
import type { BookLayout, BookPosition } from '@/lib/book';
import { cx } from '@/lib/cx';
import type { DraftErrors, EntryDraft } from '@/lib/entryDraft';
import type { CollectionItem } from '@/lib/library';
import type { CaptureEditing } from './EditCaptures';
import { EditFirstPage } from './EditFirstPage';
import { EditSecondPage } from './EditSecondPage';

interface EditSpreadProps {
  draft: EntryDraft;
  errors: DraftErrors;
  collection: readonly CollectionItem[];
  position: BookPosition;
  layout: BookLayout;
  /** The last day a date may be: today, as `YYYY-MM-DD`. */
  today: string;
  /** Editing an entry: its game cannot be changed. */
  gameLocked?: boolean;
  onChange: <K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => void;
  onGoToEntry: (entry: JournalEntry) => void;
  captureEditing: CaptureEditing;
  className?: string;
}

/**
 * The open book while writing: the same sheet as `BookSpread` with editable pages. In `spread` both
 * pages are on screen; in `single` only the page the position points to. The draft lives outside,
 * so nothing written is lost when the page changes or the book changes layout.
 */
export function EditSpread({
  draft,
  errors,
  collection,
  position,
  layout,
  today,
  gameLocked,
  onChange,
  onGoToEntry,
  captureEditing,
  className,
}: EditSpreadProps) {
  const isSpread = layout === 'spread';
  const chosen = draft.game;
  const title =
    chosen?.kind === 'existing'
      ? collection.find((item) => item.game.id === chosen.gameId)?.game.title
      : chosen?.title;

  const first = (
    <EditFirstPage
      draft={draft}
      errors={errors}
      collection={collection}
      gameLocked={gameLocked}
      onChange={onChange}
      onGoToEntry={onGoToEntry}
      captureEditing={captureEditing}
    />
  );
  const second = (showTitle: boolean) => (
    <EditSecondPage
      draft={draft}
      errors={errors}
      today={today}
      title={title}
      showTitle={showTitle}
      onChange={onChange}
    />
  );

  return (
    <div className={cx('book-sheet', isSpread && 'book-sheet--spread', className)}>
      {isSpread ? (
        <>
          {first}
          {second(false)}
          <span aria-hidden="true" className="book-spine" />
        </>
      ) : position.side === 'first' ? (
        first
      ) : (
        second(true)
      )}
    </div>
  );
}
