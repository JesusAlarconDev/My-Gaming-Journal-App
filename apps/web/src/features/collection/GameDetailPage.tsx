import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, SearchX, Trash2 } from 'lucide-react';
import { buttonStyles } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CoverPlaceholder } from '@/components/ui/CoverPlaceholder';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { UndoNotice } from '@/components/ui/UndoNotice';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useGameDetail, type GameDetailItem } from '@/hooks/useGameDetail';
import { useJournalActions } from '@/hooks/useJournalActions';
import { useUndoNotice } from '@/hooks/useUndoNotice';
import { collectionParams, collectionPath } from '@/lib/collectionLinks';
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

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-start">
        <div className="mx-auto w-full max-w-xs rounded-sm bg-paper p-3 pb-4 shadow-paper ring-1 ring-cocoa/5 md:mx-0 motion-safe:-rotate-1">
          {/* The covers are 3:4: the whole picture is shown here, unlike on the square cards. */}
          <div className="aspect-3/4 overflow-hidden bg-cream">
            {game.coverUrl ? (
              <img
                src={game.coverUrl}
                alt={t('game.coverAlt', { title: game.title })}
                className="h-full w-full object-cover"
              />
            ) : (
              <CoverPlaceholder title={game.title} />
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          <dl className="space-y-4">
            <Fact label={t('gameDetail.developer')}>{game.details.developers.join(', ')}</Fact>
            <Fact label={t('gameDetail.releaseYear')}>{game.releaseYear}</Fact>
            <Fact label={t('gameDetail.genres')}>
              <Tags values={game.genres.map((genre) => genre.name)} />
            </Fact>
            <Fact label={t('gameDetail.platforms')}>
              <Tags values={game.platforms} />
            </Fact>
            <Fact label={t('gameDetail.description')}>{game.details.summary}</Fact>
          </dl>

          <Link
            to="/journal"
            state={journalTargetState({ kind: entry ? 'open' : 'new', gameId: game.id })}
            className={buttonStyles('primary')}
          >
            {t(entry ? 'collection.viewEntry' : 'collection.writeEntry')}
          </Link>
        </div>
      </div>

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

/** One piece of information; what is missing says so, as the label is never left out. */
function Fact({ label, children }: { label: string; children?: ReactNode }) {
  const t = useT();
  const missing = children === undefined || children === null || children === '';
  return (
    <div>
      <dt className="text-sm font-semibold text-cocoa-soft">{label}</dt>
      <dd className="mt-1 break-words">
        {missing ? (
          <span className="text-cocoa-soft">{t('gameDetail.unspecified')}</span>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}

function Tags({ values }: { values: readonly string[] }) {
  const t = useT();
  if (values.length === 0)
    return <span className="text-cocoa-soft">{t('gameDetail.unspecified')}</span>;
  return (
    <ul className="flex flex-wrap gap-2">
      {values.map((value) => (
        <li key={value} className="rounded-full bg-paper px-3 py-1 text-sm ring-1 ring-cocoa/15">
          {value}
        </li>
      ))}
    </ul>
  );
}
