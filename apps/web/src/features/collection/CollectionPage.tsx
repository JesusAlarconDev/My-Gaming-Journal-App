import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Library, SearchX } from 'lucide-react';
import { Button, buttonStyles } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { PolaroidCard, type Tilt } from '@/components/ui/PolaroidCard';
import { UndoNotice } from '@/components/ui/UndoNotice';
import { useCollectionView } from '@/hooks/useCollectionView';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useJournalActions } from '@/hooks/useJournalActions';
import { useLibrary } from '@/hooks/useLibrary';
import { useRemoval } from '@/hooks/useRemoval';
import { useUndoNotice } from '@/hooks/useUndoNotice';
import { useT } from '@/lib/i18n';
import { journalTargetState } from '@/lib/journalTarget';
import type { CollectionItem } from '@/lib/library';
import { isSampleGame, neighbourId } from '@/lib/removal';
import { CollectionFilters } from './CollectionFilters';
import { GameMenu } from './GameMenu';

const TILTS: Tilt[] = [-1, 1, 0, 2, -2, 0];

/** Where the focus goes after a game is removed or brought back; `n` makes each request new. */
interface FocusRequest {
  n: number;
  /** The game whose button gets the focus. Without one, the search box (or the empty state). */
  gameId?: string;
}

/** The game the player is being asked about, and the card the focus will go to if they agree. */
interface Removing {
  item: CollectionItem;
  focusId?: string;
}

export function CollectionPage() {
  const t = useT();
  const library = useLibrary();
  const actions = useJournalActions();
  const notices = useUndoNotice();
  const { reload } = library;
  const removal = useRemoval({ reload, notices });
  useDocumentTitle(t('nav.collection'));

  const [removing, setRemoving] = useState<Removing | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest>({ n: 0 });
  const emptyRef = useRef<HTMLDivElement>(null);
  const isEmpty = library.status === 'success' && library.data.collection.length === 0;

  // With no game left there is no card and no search box: the focus goes to the empty state.
  useEffect(() => {
    if (focusRequest.n > 0 && isEmpty) emptyRef.current?.focus();
  }, [focusRequest, isEmpty]);

  const confirmRemove = async () => {
    if (!removing) return;
    const { item, focusId } = removing;
    const { game, entry } = item;
    await removal.run({
      remove: () => actions.deleteGame(game.id),
      restore: () => actions.restoreGame(game.id),
      removedMessage: t(
        entry ? 'collection.remove.removedWithEntry' : 'collection.remove.removed',
        {
          title: game.title,
        },
      ),
      restoredMessage: t(
        entry ? 'collection.remove.restoredWithEntry' : 'collection.remove.restored',
        { title: game.title },
      ),
      failMessage: t('collection.remove.error'),
      afterRemove: () => {
        setRemoving(null);
        setFocusRequest((current) => ({ n: current.n + 1, gameId: focusId }));
      },
      afterRestore: () => setFocusRequest((current) => ({ n: current.n + 1, gameId: game.id })),
    });
    setRemoving(null); // Also when it failed: the notice says so.
  };

  const asking = removing?.item;
  const description = asking
    ? [
        t(asking.entry ? 'collection.remove.confirmWithEntry' : 'collection.remove.confirmNoEntry'),
        isSampleGame(asking.game) ? t('collection.remove.sampleHint') : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  return (
    <>
      <PageHeader title={t('nav.collection')} description={t('collection.description')} />
      {library.status === 'loading' && <LoadingState />}
      {library.status === 'error' && <ErrorState />}
      {library.status === 'success' &&
        (isEmpty ? (
          <div ref={emptyRef} tabIndex={-1} className="outline-none">
            <EmptyState
              icon={<Library size={32} />}
              title={t('collection.emptyTitle')}
              description={t('collection.emptyDescription')}
            />
          </div>
        ) : (
          <CollectionView
            collection={library.data.collection}
            focusRequest={focusRequest}
            onAskRemove={(item, focusId) => setRemoving({ item, focusId })}
          />
        ))}
      <ConfirmDialog
        open={removing !== null}
        destructive
        busy={removal.busy}
        title={t('collection.remove.confirmTitle', { title: asking?.game.title ?? '' })}
        description={description}
        confirmLabel={t('collection.remove.confirm')}
        cancelLabel={t('collection.remove.cancel')}
        onConfirm={confirmRemove}
        onCancel={() => {
          if (!removal.busy) setRemoving(null);
        }}
      />
      <UndoNotice notice={notices.notice} onDismiss={notices.dismiss} />
    </>
  );
}

interface CollectionViewProps {
  collection: CollectionItem[];
  focusRequest: FocusRequest;
  /** The player chose "Eliminar juego" on a card; `focusId` is the card that would get the focus. */
  onAskRemove: (item: CollectionItem, focusId: string | undefined) => void;
}

/** The loaded collection with its search and filters; the address keeps what the player chose. */
function CollectionView({ collection, focusRequest, onAskRemove }: CollectionViewProps) {
  const t = useT();
  const view = useCollectionView(collection);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const clear = () => {
    view.clear();
    searchRef.current?.focus();
  };

  // After a game goes or comes back: its neighbour's button, or the search box if there is none.
  useEffect(() => {
    if (focusRequest.n === 0) return;
    const card = focusRequest.gameId
      ? listRef.current?.querySelector<HTMLElement>(`[data-game-id="${focusRequest.gameId}"] a`)
      : null;
    (card ?? searchRef.current)?.focus();
  }, [focusRequest]);

  const visibleIds = view.results.map(({ game }) => game.id);

  return (
    <>
      <CollectionFilters
        query={view.query}
        genres={view.genres}
        shown={view.results.length}
        total={view.total}
        activeFilters={view.activeFilters}
        isDefault={view.isDefault}
        onSearch={view.setSearch}
        onStatus={view.setStatus}
        onGenre={view.setGenre}
        onSort={view.setSort}
        onClear={view.clear}
        searchRef={searchRef}
      />
      {view.results.length === 0 ? (
        <EmptyState
          icon={<SearchX size={32} />}
          title={t('collection.noMatchTitle')}
          description={t('collection.noMatchDescription')}
          action={
            <Button variant="secondary" onClick={clear}>
              {t('collection.filters.clear')}
            </Button>
          }
        />
      ) : (
        <ul
          ref={listRef}
          className="grid grid-cols-1 gap-x-5 gap-y-8 min-[30rem]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {view.results.map((item, index) => {
            const { game, entry } = item;
            return (
              // The card with its menu open rises above the next ones, which are tilted or lifted.
              <li
                key={game.id}
                data-game-id={game.id}
                className="relative has-[[aria-expanded=true]]:z-30"
              >
                <PolaroidCard
                  title={game.title}
                  coverUrl={game.coverUrl}
                  subtitle={game.genres.join(' · ')}
                  status={entry?.status}
                  rating={entry?.rating}
                  tilt={TILTS[index % TILTS.length]}
                  // One main action per card: write the entry of a game that has none, or go to the
                  // one it has. Neither the card nor its picture is a link. The menu holds the
                  // other thing that can be done to the game.
                  action={
                    <Link
                      to="/journal"
                      state={journalTargetState({ kind: entry ? 'open' : 'new', gameId: game.id })}
                      aria-label={t(
                        entry ? 'collection.viewEntryFor' : 'collection.writeEntryFor',
                        {
                          title: game.title,
                        },
                      )}
                      className={buttonStyles('secondary', 'w-full')}
                    >
                      {t(entry ? 'collection.viewEntry' : 'collection.writeEntry')}
                    </Link>
                  }
                  menu={
                    <GameMenu
                      title={game.title}
                      onDelete={() => onAskRemove(item, neighbourId(visibleIds, game.id))}
                    />
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
