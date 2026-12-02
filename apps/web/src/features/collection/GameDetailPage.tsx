import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, SearchX, Trash2 } from 'lucide-react';
import { GameSheet } from '@/components/GameSheet';
import { buttonStyles } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { UndoNotice } from '@/components/ui/UndoNotice';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useGameDetail, type GameDetailItem } from '@/hooks/useGameDetail';
import { useJournalActions } from '@/hooks/useJournalActions';
import { useUndoNotice } from '@/hooks/useUndoNotice';
import { catalogGamePath, collectionParams, collectionPath } from '@/lib/collectionLinks';
import { useT } from '@/lib/i18n';
import { journalTargetState } from '@/lib/journalTarget';
import { removedGameState } from '@/lib/removedGame';
import { gameRemovalTexts } from './gameRemovalTexts';

/** The page of one game: what is known about it and the way to its entry in the journal. */
export function GameDetailPage() {
  const t = useT();
  const { gameId } = useParams();
  const [searchParams] = useSearchParams();
  const detail = useGameDetail(gameId);
  const backTo = collectionPath(collectionParams(searchParams));

  const found = detail.status === 'success' ? detail.item : undefined;
  const notFound = detail.status === 'success' && !found;
  useDocumentTitle(
    found ? found.game.title : notFound ? t('gameDetail.notFoundTitle') : t('gameDetail.title'),
  );

  if (found) return <GameDetail item={found} backTo={backTo} />;

  return (
    <>
      <PageHeader title={notFound ? t('gameDetail.notFoundTitle') : t('gameDetail.title')} />
      {detail.status === 'loading' && <LoadingState />}
      {detail.status === 'error' && <ErrorState error={detail.error} />}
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
    </>
  );
}

function GameDetail({ item, backTo }: { item: GameDetailItem; backTo: string }) {
  const t = useT();
  const navigate = useNavigate();
  const actions = useJournalActions();
  const notices = useUndoNotice();
  const { game, entry } = item;
  const [searchParams] = useSearchParams();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const texts = gameRemovalTexts(t, game, entry !== undefined);

  const confirmRemove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await actions.deleteGame(game.id);
    } catch {
      setBusy(false);
      setAsking(false);
      notices.fail(texts.failMessage);
      return;
    }
    // The Collection offers "Deshacer": this page is gone once it is on screen.
    navigate(backTo, {
      state: removedGameState({
        gameId: game.id,
        title: game.title,
        hadEntry: entry !== undefined,
      }),
    });
  };

  return (
    <>
      {/* The way back on the left and, apart from the main action, removing the game on the right. */}
      <div className="mb-4 flex items-center justify-between gap-4">
        <Link
          to={backTo}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-cocoa underline-offset-4 hover:underline"
        >
          <ArrowLeft aria-hidden="true" size={18} />
          {t('gameDetail.back')}
        </Link>
        <button
          type="button"
          aria-label={t('gameDetail.remove')}
          title={t('gameDetail.remove')}
          onClick={() => setAsking(true)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper text-rose-deep shadow-paper transition-colors hover:bg-rose/25"
        >
          <Trash2 aria-hidden="true" size={20} />
        </button>
      </div>
      <PageHeader title={game.title} />

      <GameSheet
        title={game.title}
        source={game.source}
        coverUrl={game.coverUrl}
        releaseYear={game.releaseYear}
        platforms={game.platforms}
        genres={game.genres}
        details={game.details}
        catalogHref={(igdbId) => catalogGamePath(igdbId, collectionParams(searchParams))}
        actions={
          <Link
            to="/journal"
            state={journalTargetState({ kind: entry ? 'open' : 'new', gameId: game.id })}
            className={buttonStyles('primary')}
          >
            {t(entry ? 'collection.viewEntry' : 'collection.writeEntry')}
          </Link>
        }
      />

      <ConfirmDialog
        open={asking}
        destructive
        busy={busy}
        title={texts.confirmTitle}
        description={texts.description}
        confirmLabel={t('collection.remove.confirm')}
        cancelLabel={t('collection.remove.cancel')}
        onConfirm={confirmRemove}
        onCancel={() => {
          if (!busy) setAsking(false);
        }}
      />
      <UndoNotice notice={notices.notice} onDismiss={notices.dismiss} />
    </>
  );
}
