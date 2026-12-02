import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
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
import { CATALOG_PARAM, gameDetailPath } from '@/lib/collectionLinks';
import { collectionQueryToParams } from '@/lib/collectionView';
import { journalTargetState } from '@/lib/journalTarget';
import type { CollectionItem } from '@/lib/library';
import { readRemovedGame } from '@/lib/removedGame';
import { neighbourId } from '@/lib/removal';
import { CatalogSearch } from './CatalogSearch';
import { CollectionFilters } from './CollectionFilters';
import { GameMenu } from './GameMenu';
import { gameRemovalTexts } from './gameRemovalTexts';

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
  const navigate = useNavigate();
  const location = useLocation();
  useDocumentTitle(t('nav.collection'));

  // A game removed from its own page comes with its "Deshacer": it is read at the first render and
  // then cleared from the history, so reloading or coming back with "atrás" does not offer it again.
  const [cameRemoved] = useState(() => readRemovedGame(location.state));
  const hasRemovedState = readRemovedGame(location.state) !== undefined;
  useEffect(() => {
    if (hasRemovedState) {
      navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: null },
      );
    }
  }, [hasRemovedState, navigate, location.pathname, location.search]);

  const [removing, setRemoving] = useState<Removing | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest>({ n: 0 });
  const emptyRef = useRef<HTMLDivElement>(null);
  const catalogRef = useRef<HTMLInputElement>(null);
  const offered = useRef(false);
  const isEmpty = library.status === 'success' && library.data.collection.length === 0;

  // With no game left there is no card and no search box: the focus goes to the empty state.
  useEffect(() => {
    if (focusRequest.n > 0 && isEmpty) emptyRef.current?.focus();
  }, [focusRequest, isEmpty]);

  // The game was removed on its own page, which is gone: the "Deshacer" is offered here.
  const { offer } = removal;
  useEffect(() => {
    if (!cameRemoved || offered.current) return;
    offered.current = true;
    const { gameId, title, hadEntry } = cameRemoved;
    const texts = gameRemovalTexts(
      t,
      { id: gameId, title, source: 'custom', platforms: [], genres: [] },
      hadEntry,
    );
    offer({
      restore: () => actions.restoreGame(gameId),
      removedMessage: texts.removedMessage,
      restoredMessage: texts.restoredMessage,
      afterRestore: () => setFocusRequest((current) => ({ n: current.n + 1, gameId })),
    });
  }, [cameRemoved, offer, actions, t]);

  const confirmRemove = async () => {
    if (!removing) return;
    const { item, focusId } = removing;
    const { game, entry } = item;
    const texts = gameRemovalTexts(t, game, entry !== undefined);
    await removal.run({
      remove: () => actions.deleteGame(game.id),
      restore: () => actions.restoreGame(game.id),
      removedMessage: texts.removedMessage,
      restoredMessage: texts.restoredMessage,
      failMessage: texts.failMessage,
      afterRemove: () => {
        setRemoving(null);
        setFocusRequest((current) => ({ n: current.n + 1, gameId: focusId }));
      },
      afterRestore: () => setFocusRequest((current) => ({ n: current.n + 1, gameId: game.id })),
    });
    setRemoving(null); // Also when it failed: the notice says so.
  };

  const asking = removing?.item;
  const askingTexts = asking ? gameRemovalTexts(t, asking.game, asking.entry !== undefined) : null;

  return (
    <>
      <PageHeader title={t('nav.collection')} description={t('collection.description')} />
      {library.status === 'loading' && <LoadingState />}
      {library.status === 'error' && <ErrorState error={library.error} />}
      {library.status === 'success' && (
        <>
          <CatalogSearch
            collection={library.data.collection}
            onAdded={library.reload}
            inputRef={catalogRef}
          />
          <section aria-labelledby="my-games">
            <h2 id="my-games" className="mb-4 font-display text-2xl">
              {t('catalog.myGames')}
            </h2>
            {isEmpty ? (
              <div ref={emptyRef} tabIndex={-1} className="outline-none">
                <EmptyState
                  icon={<Library size={32} />}
                  title={t('collection.emptyTitle')}
                  description={t('collection.emptyDescription')}
                  action={
                    <Button onClick={() => catalogRef.current?.focus()}>
                      {t('collection.emptyAction')}
                    </Button>
                  }
                />
              </div>
            ) : (
              <CollectionView
                collection={library.data.collection}
                focusRequest={focusRequest}
                onAskRemove={(item, focusId) => setRemoving({ item, focusId })}
              />
            )}
          </section>
        </>
      )}
      <ConfirmDialog
        open={removing !== null}
        destructive
        busy={removal.busy}
        title={askingTexts?.confirmTitle ?? t('collection.remove.confirmTitle', { title: '' })}
        description={askingTexts?.description ?? ''}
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
  /** The player chose "Quitar de mi colección" on a card; `focusId` is the card that would get the focus. */
  onAskRemove: (item: CollectionItem, focusId: string | undefined) => void;
}

/** The loaded collection with its search and filters; the address keeps what the player chose. */
function CollectionView({ collection, focusRequest, onAskRemove }: CollectionViewProps) {
  const t = useT();
  const view = useCollectionView(collection);
  const [params] = useSearchParams();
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
      ? listRef.current?.querySelector<HTMLElement>(
          `[data-game-id="${focusRequest.gameId}"] [data-card-action]`,
        )
      : null;
    (card ?? searchRef.current)?.focus();
  }, [focusRequest]);

  const visibleIds = view.results.map(({ game }) => game.id);
  // What a game's page needs to come back to this same view, the catalogue search too.
  const back = collectionQueryToParams(view.query);
  const catalogText = params.get(CATALOG_PARAM);
  if (catalogText) back.set(CATALOG_PARAM, catalogText);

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
                  subtitle={game.genres.map((genre) => genre.name).join(' · ')}
                  status={entry?.status}
                  rating={entry?.rating}
                  tilt={TILTS[index % TILTS.length]}
                  href={gameDetailPath(game.id, back)}
                  // One main action per card: write the entry of a game that has none, or go to the
                  // one it has. The title (and the picture, for the mouse) lead to the game's page. The menu holds the
                  // other thing that can be done to the game.
                  action={
                    <Link
                      data-card-action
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
