import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus, SearchX } from 'lucide-react';
import type { CatalogGame } from '@game-journal/contracts';
import { GameSheet } from '@/components/GameSheet';
import { Button, buttonStyles } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAddToCollection } from '@/hooks/useAddToCollection';
import { useCatalogGame } from '@/hooks/useCatalogGame';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  catalogGamePath,
  collectionParams,
  collectionPath,
  gameDetailPath,
} from '@/lib/collectionLinks';
import { useT } from '@/lib/i18n';
import { isServiceError } from '@/services/errors';

/**
 * The page of a catalogue game that is not in the collection yet. Once it is (on arrival, or after
 * adding it here), the app goes on to its page in the collection.
 */
export function CatalogGamePage() {
  const t = useT();
  const { igdbId: raw = '' } = useParams();
  const igdbId = /^[1-9]\d{0,9}$/.test(raw) ? Number(raw) : undefined;
  const [searchParams] = useSearchParams();
  const params = collectionParams(searchParams);
  const backTo = collectionPath(params);
  const page = useCatalogGame(igdbId);

  const game = page.status === 'success' ? page.data : undefined;
  const notFound = page.status === 'success' && !game;
  useDocumentTitle(
    game ? game.title : notFound ? t('gameDetail.notFoundTitle') : t('gameDetail.title'),
  );

  if (game?.collectionGameId) {
    return <Navigate to={gameDetailPath(game.collectionGameId, params)} replace />;
  }

  const back = (
    <Link
      to={backTo}
      className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-cocoa underline-offset-4 hover:underline"
    >
      <ArrowLeft aria-hidden="true" size={18} />
      {t('gameDetail.back')}
    </Link>
  );

  return (
    <>
      <div>{back}</div>
      <PageHeader
        title={game?.title ?? (notFound ? t('gameDetail.notFoundTitle') : t('gameDetail.title'))}
      />
      {page.status === 'loading' && <LoadingState />}
      {page.status === 'error' && (
        <div className="flex flex-wrap items-center gap-3">
          <ErrorState error={page.error} />
          {/* A failed retry leaves the same message on screen. */}
          <Button variant="secondary" onClick={() => void page.reload().catch(() => {})}>
            {t('catalog.retry')}
          </Button>
        </div>
      )}
      {notFound && (
        <EmptyState
          icon={<SearchX size={32} />}
          title={t('gameDetail.notFoundTitle')}
          description={t('gameDetail.notFoundDescription')}
          action={
            <Link to={backTo} className={buttonStyles('secondary')}>
              {t('gameDetail.back')}
            </Link>
          }
        />
      )}
      {game && (
        <GameSheet
          title={game.title}
          source="igdb"
          coverUrl={game.coverUrl}
          releaseYear={game.releaseYear}
          platforms={game.platforms}
          genres={game.genres}
          details={game.details}
          catalogHref={(id) => catalogGamePath(id, params)}
          // A new button per game, so nothing is carried over from one page to the next.
          actions={<AddButton key={game.igdbId} game={game} params={params} />}
        />
      )}
    </>
  );
}

function AddButton({ game, params }: { game: CatalogGame; params: URLSearchParams }) {
  const t = useT();
  const navigate = useNavigate();
  const { add, adding } = useAddToCollection();
  const [failure, setFailure] = useState<'common.catalogError' | 'catalog.addError'>();

  const addGame = async () => {
    setFailure(undefined);
    try {
      const gameId = await add(game.igdbId);
      if (gameId) navigate(gameDetailPath(gameId, params), { replace: true });
    } catch (error) {
      setFailure(
        isServiceError(error, 'provider_unavailable') ? 'common.catalogError' : 'catalog.addError',
      );
    }
  };

  return (
    <div className="space-y-2">
      <Button aria-disabled={adding !== undefined || undefined} onClick={() => void addGame()}>
        <Plus aria-hidden="true" size={18} />
        {adding === undefined ? t('catalog.add') : t('catalog.adding')}
      </Button>
      <div aria-live="polite">
        {failure && <p className="text-sm font-semibold text-rose-deep">{t(failure)}</p>}
      </div>
    </div>
  );
}
