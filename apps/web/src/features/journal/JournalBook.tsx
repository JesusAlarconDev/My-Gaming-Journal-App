import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  BOOKMARK_LIMIT,
  type Bookmark,
  type BookmarkLook,
  type JournalEntry,
} from '@game-journal/contracts';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { UndoNotice } from '@/components/ui/UndoNotice';
import { useBookEditing } from '@/hooks/useBookEditing';
import { useBookLayout } from '@/hooks/useBookLayout';
import { useJournalActions } from '@/hooks/useJournalActions';
import { WIDE_SCREEN_QUERY, useMediaQuery } from '@/hooks/useMediaQuery';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { useRemoval } from '@/hooks/useRemoval';
import { useUndoNotice } from '@/hooks/useUndoNotice';
import { announcementLabel, lastPosition, type BookLayout } from '@/lib/book';
import {
  INDEX_START,
  clampPlace,
  entryPlace,
  nextPlace,
  placeAfterRemoval,
  placeAnnouncement,
  placeLabel,
  previousPlace,
  type BookPlace,
} from '@/lib/bookPlace';
import { bookmarkTabs, canAddBookmark, railTabs } from '@/lib/bookmarks';
import { cx } from '@/lib/cx';
import { todayLocal, validateDraft, type DraftErrors } from '@/lib/entryDraft';
import { useT } from '@/lib/i18n';
import type { CollectionItem, JournalItem } from '@/lib/library';
import { BookCover } from './BookCover';
import { BookControls } from './BookControls';
import { BookIconButton } from './BookIconButton';
import { BookmarkRail } from './BookmarkRail';
import { BookmarkTail } from './BookmarkTail';
import { BookmarkToggle } from './BookmarkToggle';
import { BookSpread } from './BookSpread';
import { CoverOpenOverlay } from './CoverOpenOverlay';
import { EditActions } from './EditActions';
import { EditPencil } from './EditPencil';
import { EditSpread } from './EditSpread';
import { IndexSpread } from './IndexSpread';
import { NewEntryPencil } from './NewEntryPencil';
import { PageTurnOverlay, type TurnDirection } from './PageTurnOverlay';
import { RemoveEntryButton } from './RemoveEntryButton';

interface JournalBookProps {
  /** Entries from the oldest to the newest, already joined with their game. */
  items: JournalItem[];
  /** Every game with its entry, for the search box of a new entry. Defaults to the games of `items`. */
  collection?: CollectionItem[];
  /** Runs after an entry is saved and before the book shows it (e.g. to reload the data). */
  onSaved?: (entry: JournalEntry) => Promise<void> | void;
  /** Reads the data again after an entry is removed or brought back, before the book shows the result. */
  onChanged?: () => Promise<void> | void;
  /**
   * Opens the book on the page of a new entry with this game chosen, e.g. when the player comes from
   * the Collection. Only read when the book is first drawn; ignored if the game is unknown or already
   * has an entry.
   */
  startNewEntryFor?: string;
  /**
   * Opens the book already open on the entry of this game, e.g. when the player comes from the
   * Collection. Only read when the book is first drawn; ignored if the game has no entry.
   */
  openEntryFor?: string;
  /** Tells the page whether something unsaved is being written, so it can protect it. Must be stable. */
  onDirtyChange?: (dirty: boolean) => void;
  /**
   * The player's bookmarks. Without them (or without the three actions) the book draws no bookmark
   * at all, only the "Índice" tab.
   */
  bookmarks?: Bookmark[];
  /** Puts a bookmark on an entry. Rejects when it could not be saved; the book says so. */
  onAddBookmark?: (entryId: string) => Promise<void>;
  onUpdateBookmark?: (entryId: string, look: BookmarkLook) => Promise<void>;
  onRemoveBookmark?: (entryId: string) => Promise<void>;
  /** Forces the layout instead of measuring the container; meant for tests. */
  layout?: BookLayout;
  /** Forces the narrow-book mode; meant for tests. */
  compactCaptures?: boolean;
  /** The current local day as `YYYY-MM-DD`; meant for tests. */
  today?: () => string;
}

/** The page that holds the first field with an error, so a narrow book can turn to it. */
function firstErrorSide(errors: DraftErrors): 'first' | 'second' | undefined {
  if (errors.game || errors.review) return 'first';
  return Object.keys(errors).length > 0 ? 'second' : undefined;
}

/**
 * The journal as a book: it starts closed, opens on its index (the games of the journal, before the
 * first and oldest entry) and can be closed again.
 * Focus goes to the entry when the book opens and back to the cover when it closes; it stays on the
 * pressed button when turning pages, and each change is announced through a polite live region.
 * Opening, closing and turning pages play visual-only animation layers, skipped when the user asks
 * for reduced motion; presses are ignored while a page is turning.
 *
 * It can also be written in. The pencil opens the page of a new entry after the last one (a "virtual"
 * entry that exists only while it is written) and the small pencil edits the entry on show. What
 * is written lives in `useBookEditing`; every way out goes through its `guard`, which asks first
 * when something would be lost.
 *
 * An entry that is being read can be removed with the trash button, after a question. The book then
 * shows the previous page (an entry, or the index) and a notice offers to undo it for a
 * few seconds; undoing takes the book back to the entry.
 */
export function JournalBook({
  items,
  collection: collectionProp,
  onSaved,
  onChanged,
  startNewEntryFor,
  openEntryFor,
  onDirtyChange,
  bookmarks,
  onAddBookmark,
  onUpdateBookmark,
  onRemoveBookmark,
  layout: forcedLayout,
  compactCaptures: forcedCompact,
  today = todayLocal,
}: JournalBookProps) {
  const t = useT();
  const [containerRef, measuredLayout, measuredCompact] = useBookLayout<HTMLDivElement>();
  const layout = forcedLayout ?? measuredLayout;
  const compactCaptures = forcedCompact ?? measuredCompact;

  const collection = useMemo<CollectionItem[]>(
    () => collectionProp ?? items.map(({ game, entry }) => ({ game, entry })),
    [collectionProp, items],
  );
  // Fixed when the book is first drawn: later changes of the prop must not reopen the new page.
  const [startGameId] = useState(
    () =>
      (collectionProp ?? []).find(({ game, entry }) => game.id === startNewEntryFor && !entry)?.game
        .id,
  );
  // Also fixed on the first draw. The new page wins if both were asked for; an entry that does not
  // exist leaves the book closed, as always.
  const [startIndex] = useState(() =>
    startGameId === undefined && openEntryFor !== undefined
      ? items.findIndex((candidate) => candidate.game.id === openEntryFor)
      : -1,
  );
  const startsOnEntry = startIndex >= 0;
  const editing = useBookEditing({ onSaved, today, initialNewGameId: startGameId });
  const { mode } = editing;
  const actions = useJournalActions();
  const notices = useUndoNotice();
  const reloadData = useCallback(async () => {
    await onChanged?.();
  }, [onChanged]);
  const removal = useRemoval({ reload: reloadData, notices });
  // The entry the player is being asked about, until they answer.
  const [removing, setRemoving] = useState<JournalItem | null>(null);
  // An undo that has to ask before leaving a page being written must see the page as it is then.
  const guardRef = useRef(editing.guard);
  useEffect(() => {
    guardRef.current = editing.guard;
  });

  const [open, setOpen] = useState(startGameId !== undefined || startsOnEntry);
  const [place, setPlace] = useState<BookPlace>(() =>
    startGameId !== undefined
      ? entryPlace({ entryIndex: items.length, side: 'first' })
      : startsOnEntry
        ? entryPlace({ entryIndex: startIndex, side: 'first' })
        : INDEX_START,
  );
  const coverRef = useRef<HTMLButtonElement>(null);
  const entryRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const [announcement, setAnnouncement] = useState(() => {
    const first = items[startIndex];
    return startsOnEntry && first
      ? announcementLabel(
          { entryIndex: startIndex, side: 'first' },
          layout,
          items.length,
          first.game.title,
        )
      : '';
  });
  const reducedMotion = usePrefersReducedMotion();
  const [turn, setTurn] = useState<TurnDirection | null>(null);
  const [opening, setOpening] = useState(false);
  const [closing, setClosing] = useState(false);
  // Asks for the focus to go to the heading of the entry on show (after saving or discarding).
  const [headingFocus, setHeadingFocus] = useState(startsOnEntry ? 1 : 0);
  // Asks for the focus to go to the first field with an error (after a save that did not happen).
  const [invalidFocus, setInvalidFocus] = useState(0);
  // The entry just saved or brought back, until the list that contains it arrives.
  const [pendingEntry, setPendingEntry] = useState<{
    id: string;
    announce: 'saved' | 'restored';
  } | null>(null);
  const endTurn = useCallback(() => setTurn(null), []);
  const endOpening = useCallback(() => setOpening(false), []);
  const endClosing = useCallback(() => {
    setClosing(false);
    setOpen(false);
  }, []);

  // While a new entry is written the book has one more "entry" than it has saved: its own page.
  const isNew = mode === 'new';
  const total = items.length + (isNew ? 1 : 0);
  // The index lists the saved entries: one row each.
  const rows = items.length;
  const current = clampPlace(place, layout, rows, total);
  const position = current.at === 'entry' ? current.position : undefined;
  const onIndex = current.at === 'index';
  const onNewPage = isNew && position?.entryIndex === items.length;
  const item = onNewPage || !position ? undefined : items[position.entryIndex];
  const moving = turn !== null || opening || closing;

  // Bookmarks: drawn only when the page hands them over with the ways to change them.
  const bookmarksOn =
    bookmarks !== undefined && !!onAddBookmark && !!onUpdateBookmark && !!onRemoveBookmark;
  const bookmarkList = useMemo(
    () => (bookmarksOn ? (bookmarks ?? []) : []),
    [bookmarksOn, bookmarks],
  );
  const tabs = useMemo(() => bookmarkTabs(items, bookmarkList), [items, bookmarkList]);
  // On phones only the first tabs fit above the book; the rest are reached from the index.
  const phone = !useMediaQuery(WIDE_SCREEN_QUERY);
  const openTabs = railTabs(tabs, { phone, withIndexTab: true });
  const coverTabs = railTabs(tabs, { phone, withIndexTab: false });
  const atLimit = !canAddBookmark(bookmarkList);
  const limitId = useId();
  // The entry on show has the rest of its ribbon on the page only if its tab is in the rail.
  const shownTab = item ? openTabs.findIndex((tab) => tab.item.entry.id === item.entry.id) : -1;

  useEffect(() => {
    onDirtyChange?.(editing.dirty);
  }, [editing.dirty, onDirtyChange]);

  useEffect(() => {
    if (open) entryRef.current?.focus();
    else if (wasOpen.current) coverRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // Arriving at a page to write on: the focus goes to its first field.
  useEffect(() => {
    if (!open || mode === 'reading') return;
    entryRef.current
      ?.querySelector<HTMLElement>('[role="combobox"], input, textarea, select')
      ?.focus();
  }, [open, mode]);

  useEffect(() => {
    if (headingFocus === 0) return;
    const entry = entryRef.current;
    (entry?.querySelector<HTMLElement>('h2') ?? entry)?.focus();
  }, [headingFocus]);

  // A save that did not happen leaves the focus on the first field to fix (its page is already on show).
  useEffect(() => {
    if (invalidFocus === 0) return;
    entryRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"], [data-focus-on-error]')
      ?.focus();
  }, [invalidFocus]);

  // A save refused over a capture says so next to the captures: a narrow book turns to them.
  const captureProblem = editing.uploads.error;
  const [seenProblem, setSeenProblem] = useState(captureProblem);
  if (captureProblem !== seenProblem) {
    setSeenProblem(captureProblem);
    if (
      captureProblem?.key === 'book.captureErrors.unavailable' &&
      layout === 'single' &&
      position?.side === 'second'
    ) {
      setPlace(entryPlace({ ...position, side: 'first' }));
    }
  }

  // The saved (or restored) entry is shown as soon as the reloaded list holds it. This is adjusting
  // state while rendering, which React allows for the component's own state: no render shows a
  // stale position.
  if (pendingEntry !== null) {
    const index = items.findIndex((candidate) => candidate.entry.id === pendingEntry.id);
    const shown = items[index];
    if (shown) {
      setPendingEntry(null);
      setPlace(entryPlace({ entryIndex: index, side: 'first' }));
      setAnnouncement(
        t(pendingEntry.announce === 'saved' ? 'book.edit.saved' : 'book.remove.restored', {
          title: shown.game.title,
        }),
      );
      setHeadingFocus((count) => count + 1);
    }
  }

  const showBook = (target: BookPlace) => {
    setPlace(target);
    setAnnouncement('');
    setOpening(!reducedMotion);
    setOpen(true);
  };
  const openBook = () => showBook(INDEX_START);

  // With motion the book stays rendered while the cover closes over it, and only then unmounts.
  const closeBook = () => {
    if (closing) return;
    editing.guard(() => {
      setTurn(null);
      setOpening(false);
      if (reducedMotion) setOpen(false);
      else setClosing(true);
    });
  };

  /** `afterGo` runs once the book is at `target` (after asking, when something would be lost). */
  const goTo = (target: BookPlace, direction: TurnDirection, afterGo?: () => void) => {
    if (moving) return; // Something is still moving: ignore repeated presses.
    if (target === current) return; // Already at the end: nothing to turn.
    const go = () => {
      setPlace(target);
      if (target.at === 'index') {
        setAnnouncement(placeAnnouncement(target, layout, rows, total, ''));
      } else {
        const entry = items[target.position.entryIndex];
        if (isNew && target.position.entryIndex === items.length) {
          setAnnouncement(placeAnnouncement(target, layout, rows, total, '', true));
        } else if (entry) {
          setAnnouncement(placeAnnouncement(target, layout, rows, items.length, entry.game.title));
        }
      }
      if (!reducedMotion) setTurn(direction);
      afterGo?.();
    };
    // Turning the pages of what is being written is free; going to the index or another entry leaves it.
    const leaves = target.at === 'index' || target.position.entryIndex !== position?.entryIndex;
    if (mode !== 'reading' && leaves) editing.guard(go);
    else go();
  };
  const goNext = () => goTo(nextPlace(current, layout, rows, total), 'next');
  const goPrevious = () => goTo(previousPlace(current, layout, rows, total), 'previous');

  /**
   * Straight to the first page of an entry, in a single page turn. From the index the row that was
   * pressed goes away, so the focus goes to the heading of the entry.
   */
  const openEntryAt = (entryIndex: number, focusHeading = false) => {
    if (position?.entryIndex === entryIndex) return; // Already on it: nothing to turn.
    const forward = !position || entryIndex > position.entryIndex;
    goTo(
      entryPlace({ entryIndex, side: 'first' }),
      forward ? 'next' : 'previous',
      focusHeading ? () => setHeadingFocus((count) => count + 1) : undefined,
    );
  };

  /** The "Índice" tab: back to the first page of the index. */
  const jumpToIndex = () => {
    if (onIndex && current.page === 0) return;
    goTo(INDEX_START, 'previous');
  };

  /** A bookmark on the closed cover: the book opens straight on its entry, as from the Collection. */
  const openOnEntry = (entryIndex: number) => {
    const shown = items[entryIndex];
    if (!shown) return;
    const target = { entryIndex, side: 'first' } as const;
    setPlace(entryPlace(target));
    setAnnouncement(announcementLabel(target, layout, items.length, shown.game.title));
    setOpening(false);
    setOpen(true);
    setHeadingFocus((count) => count + 1);
  };

  const failBookmark = () => notices.fail(t('book.bookmarks.error'));
  const addBookmark = (entryId: string) => {
    onAddBookmark?.(entryId).catch(failBookmark);
  };
  const updateBookmark = (entryId: string, look: BookmarkLook) => {
    onUpdateBookmark?.(entryId, look).catch(failBookmark);
  };
  const removeBookmark = (entryId: string) => {
    onRemoveBookmark?.(entryId).catch(failBookmark);
  };

  const goToEntry = (entry: JournalEntry) => {
    const index = items.findIndex((candidate) => candidate.entry.id === entry.id);
    if (index >= 0) goTo(entryPlace({ entryIndex: index, side: 'first' }), 'previous');
  };

  /** The page of a new entry, after the last one. `gameId` arrives chosen, e.g. from the Collection. */
  const newPage = (): BookPlace => entryPlace({ entryIndex: items.length, side: 'first' });
  const startNewEntry = () => {
    if (moving) return;
    editing.guard(() => {
      editing.startNew();
      setPlace(newPage());
      setAnnouncement(t('book.new.entry'));
      if (!reducedMotion) setTurn('next');
    });
  };
  const startNewFromCover = () => {
    editing.startNew();
    showBook(newPage());
  };
  const startEditing = () => {
    if (item) editing.startEdit(item);
  };

  const askRemove = () => {
    if (moving || !item) return;
    setRemoving(item);
  };
  const cancelRemove = () => {
    if (!removal.busy) setRemoving(null);
  };
  const confirmRemove = async () => {
    const target = removing;
    if (!target) return;
    const { entry, game } = target;
    const index = items.findIndex((candidate) => candidate.entry.id === entry.id);
    const remaining = items.length - 1;
    await removal.run({
      remove: () => actions.deleteEntry(entry.id),
      restore: () => actions.restoreEntry(entry.id),
      removedMessage: t('book.remove.removed', { title: game.title }),
      failMessage: t('book.remove.error'),
      // The question stays open until the data shows the removal, so the entry never flashes again.
      afterRemove: () => {
        setRemoving(null);
        setPlace(placeAfterRemoval(index, remaining, layout));
        setHeadingFocus((count) => count + 1);
      },
      guardRestore: (go) => guardRef.current(go),
      afterRestore: () => setPendingEntry({ id: entry.id, announce: 'restored' }),
    });
    setRemoving(null); // Also when it failed: the notice says so.
  };

  /** Back from a new entry that was not kept: to the last entry, or to the index of an empty journal. */
  const backToLastEntry = () => {
    const back = lastPosition(items.length);
    const last = items[back.entryIndex];
    setPlace(last ? entryPlace(back) : INDEX_START);
    if (last) {
      setAnnouncement(announcementLabel(back, layout, items.length, last.game.title));
    } else {
      setAnnouncement(placeAnnouncement(INDEX_START, layout, rows, items.length, ''));
    }
    if (!reducedMotion) setTurn('previous');
    setHeadingFocus((count) => count + 1);
  };
  const discard = () => {
    if (moving) return;
    editing.discard(mode === 'new' ? backToLastEntry : () => setHeadingFocus((count) => count + 1));
  };

  const save = async () => {
    const entry = await editing.save();
    if (entry) {
      setPendingEntry({ id: entry.id, announce: 'saved' });
      return;
    }
    // In a narrow book the first error may be on the other page: turn to it before the focus goes there.
    const side = firstErrorSide(validateDraft(editing.draft, today()));
    if (position && layout === 'single' && side && position.side !== side) {
      setPlace(entryPlace({ ...position, side }));
    }
    setInvalidFocus((count) => count + 1);
  };

  // Arrow keys turn the pages anywhere inside the open book while reading. A native listener is used
  // because the book is a group, not an interactive element, and Alt+Arrow (browser history) must be
  // left alone. While writing the arrows belong to the fields (caret, stars, lists, dates).
  useEffect(() => {
    const element = bookRef.current;
    if (!open || !element) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (mode !== 'reading') return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [data-book-keys="off"]')) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrevious();
      }
    };
    element.addEventListener('keydown', onKeyDown);
    return () => element.removeEventListener('keydown', onKeyDown);
  });

  const writing = onNewPage || (mode === 'editing' && item !== undefined);
  const groupLabel = onIndex
    ? placeLabel(current, layout, rows, total)
    : onNewPage && position
      ? announcementLabel(position, layout, total, '', true)
      : item && position
        ? announcementLabel(position, layout, items.length, item.game.title)
        : t('book.label');

  const indexRowEnd = bookmarksOn
    ? (row: JournalItem) => {
        const entryId = row.entry.id;
        return (
          <BookmarkToggle
            title={row.game.title}
            bookmark={bookmarkList.find((bookmark) => bookmark.entryId === entryId)}
            atLimit={atLimit}
            limitId={limitId}
            onAdd={() => addBookmark(entryId)}
            onUpdate={(look) => updateBookmark(entryId, look)}
            onRemove={() => removeBookmark(entryId)}
          />
        );
      }
    : undefined;
  const bookmarkCount = bookmarksOn ? (
    <div className="mt-1 text-sm text-cocoa-soft">
      <p>{t('book.bookmarks.count', { n: bookmarkList.length, max: BOOKMARK_LIMIT })}</p>
      {atLimit && <p>{t('book.bookmarks.limit', { max: BOOKMARK_LIMIT })}</p>}
    </div>
  ) : undefined;
  const showRail = open || tabs.length > 0;

  return (
    // Capped so the pages stay a comfortable reading size on very wide screens. The outer box keeps
    // the room for the bookmark tabs; the inner one has no padding, so it measures the book itself.
    <div className={cx('mx-auto w-full max-w-5xl', showRail && 'book-bookmarked')}>
      <div ref={containerRef}>
        {open ? (
          <div ref={bookRef}>
            <div className="book-frame">
              <div
                ref={entryRef}
                tabIndex={-1}
                role="group"
                className={opening ? 'book-revealing' : closing ? 'book-hiding' : undefined}
                aria-label={groupLabel}
              >
                {writing && position ? (
                  <EditSpread
                    draft={editing.draft}
                    errors={editing.errors}
                    collection={collection}
                    position={position}
                    layout={layout}
                    today={today()}
                    gameLocked={mode === 'editing'}
                    onChange={editing.setField}
                    onGoToEntry={goToEntry}
                    captureEditing={{
                      pending: editing.uploads.pending,
                      error: editing.uploads.error,
                      added: editing.uploads.added,
                      removing: editing.removingCapture,
                      savedIds: editing.savedCaptureIds,
                      onAdd: (file) => void editing.uploads.add(file),
                      onRemove: editing.removeCapture,
                    }}
                  />
                ) : item && position ? (
                  <BookSpread
                    item={item}
                    position={position}
                    layout={layout}
                    compactCaptures={compactCaptures}
                  />
                ) : (
                  <IndexSpread
                    items={items}
                    page={current.at === 'index' ? current.page : 0}
                    layout={layout}
                    onOpen={(entryIndex) => openEntryAt(entryIndex, true)}
                    renderRowEnd={indexRowEnd}
                    firstPageExtra={bookmarkCount}
                  />
                )}
              </div>
              {/* Hidden while the cover moves, like the tabs, so no strip of it shows over the cover. */}
              {item && !onNewPage && shownTab >= 0 && !opening && !closing && (
                <BookmarkTail
                  bookmark={openTabs[shownTab]!.bookmark}
                  slot={shownTab + 1}
                  count={openTabs.length + 1}
                />
              )}
              {turn && <PageTurnOverlay direction={turn} layout={layout} onDone={endTurn} />}
              {(opening || closing) && (
                <CoverOpenOverlay
                  layout={layout}
                  direction={closing ? 'close' : 'open'}
                  onDone={closing ? endClosing : endOpening}
                />
              )}
              {!opening && !closing && (
                <>
                  <BookIconButton
                    label={t('book.close')}
                    onClick={closeBook}
                    className="absolute top-3 right-3 z-10"
                  >
                    <X aria-hidden="true" size={22} strokeWidth={2.5} />
                  </BookIconButton>
                  {mode === 'reading' && item && (
                    <>
                      <EditPencil onClick={startEditing} className="absolute top-3 right-17 z-10" />
                      <RemoveEntryButton
                        onClick={askRemove}
                        className="absolute top-3 right-31 z-10"
                      />
                    </>
                  )}
                </>
              )}
            </div>
            {!opening && !closing && (
              <BookmarkRail
                tabs={openTabs}
                currentEntryIndex={item && !onNewPage ? position?.entryIndex : undefined}
                indexTab={{ onIndex, onGo: jumpToIndex }}
                onGo={(entryIndex) => openEntryAt(entryIndex)}
              />
            )}
            <BookControls
              place={current}
              layout={layout}
              rows={rows}
              total={total}
              isNew={onNewPage}
              onPrevious={goPrevious}
              onNext={goNext}
            />
            {mode !== 'reading' && (
              <EditActions
                saving={editing.saving}
                uploading={editing.uploads.isUploading}
                saveFailed={editing.saveFailed}
                onSave={save}
                onDiscard={discard}
              />
            )}
            <p aria-live="polite" className="sr-only">
              {announcement}
            </p>
            <NewEntryPencil onClick={startNewEntry} inactive={mode === 'new'} />
          </div>
        ) : (
          <>
            <div
              className={cx(
                'bookmark-cover-host',
                layout === 'spread' && 'bookmark-cover-host--spread',
              )}
            >
              <BookCover ref={coverRef} onOpen={openBook} layout={layout} />
              <BookmarkRail tabs={coverTabs} onGo={openOnEntry} onCover />
            </div>
            <NewEntryPencil onClick={startNewFromCover} />
          </>
        )}
        {bookmarksOn && (
          // What a toggle that cannot add one more points to; read with it, never on its own.
          <p id={limitId} hidden>
            {t('book.bookmarks.limit', { max: BOOKMARK_LIMIT })}
          </p>
        )}
        <ConfirmDialog
          open={editing.confirming}
          title={t('book.confirm.title')}
          description={t('book.confirm.description')}
          confirmLabel={t('book.confirm.discard')}
          cancelLabel={t('book.confirm.stay')}
          onConfirm={editing.confirmLeave}
          onCancel={editing.stay}
        />
        <ConfirmDialog
          open={removing !== null}
          destructive
          busy={removal.busy}
          title={t('book.remove.confirmTitle', { title: removing?.game.title ?? '' })}
          description={t('book.remove.confirmDescription', { title: removing?.game.title ?? '' })}
          confirmLabel={t('book.remove.confirm')}
          cancelLabel={t('book.remove.cancel')}
          onConfirm={confirmRemove}
          onCancel={cancelRemove}
        />
        <UndoNotice notice={notices.notice} onDismiss={notices.dismiss} />
      </div>
    </div>
  );
}
