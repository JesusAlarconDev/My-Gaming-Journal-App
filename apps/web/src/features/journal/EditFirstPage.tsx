import { useEffect, useId, useRef } from 'react';
import { TEXT_MAX, type JournalEntry, type Rating } from '@game-journal/contracts';
import { captureSlots } from '@/lib/book';
import { cx } from '@/lib/cx';
import {
  type DraftError,
  type DraftErrors,
  type DraftGame,
  type EntryDraft,
} from '@/lib/entryDraft';
import { useT } from '@/lib/i18n';
import type { CollectionItem } from '@/lib/library';
import { CaptureFrame } from './CaptureFrame';
import { CoverAndRating } from './CoverAndRating';
import { FieldError } from './FieldError';
import { GameCover } from './GameCover';
import { GameSearchCombobox } from './GameSearchCombobox';
import { RatingInput } from './RatingInput';
import { TextField } from './TextField';

interface EditFirstPageProps {
  draft: EntryDraft;
  errors: DraftErrors;
  /** Every game of the catalogue with its entry, if any: the search box and the chosen game come from here. */
  collection: readonly CollectionItem[];
  /** Editing an entry: the game is its heading and cannot be changed. */
  gameLocked?: boolean;
  onChange: <K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => void;
  /** The player chose a game that already has an entry. */
  onGoToEntry: (entry: JournalEntry) => void;
  className?: string;
}

/**
 * First page of a new entry or of an entry being edited: the game (a search box until one is
 * chosen, then its title and cover), the rating, empty capture frames and the review. Captures
 * cannot be edited, so the frames are the same empty ones a new entry shows when it is read.
 */
export function EditFirstPage({
  draft,
  errors,
  collection,
  gameLocked = false,
  onChange,
  onGoToEntry,
  className,
}: EditFirstPageProps) {
  const t = useT();
  const gameErrorId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Choosing or changing the game swaps the search box for the title and back: the focus would be
  // lost with the element that had it, so it is sent to the one that takes its place.
  const focusAfterSwap = useRef<'search' | 'heading' | null>(null);
  const message = (error?: DraftError) => (error ? t(error.key, error.params) : undefined);

  const chosen = draft.game;
  const known =
    chosen?.kind === 'existing'
      ? collection.find((item) => item.game.id === chosen.gameId)?.game
      : undefined;
  const title = chosen && chosen.kind !== 'existing' ? chosen.title : known?.title;
  const coverUrl = chosen?.kind === 'catalog' ? chosen.coverUrl : known?.coverUrl;
  const gameError = message(errors.game);

  useEffect(() => {
    const target = focusAfterSwap.current;
    if (target === 'search' && !title) searchRef.current?.focus();
    else if (target === 'heading' && title) headingRef.current?.focus();
    else return;
    focusAfterSwap.current = null;
  });

  const chooseGame = (game: DraftGame) => {
    focusAfterSwap.current = 'heading';
    onChange('game', game);
  };
  const changeGame = () => {
    focusAfterSwap.current = 'search';
    onChange('game', undefined);
  };

  return (
    <section
      aria-label={title ? t('book.firstPage', { title }) : t('book.new.entry')}
      // Scrollable regions must be focusable so keyboard users can reach the overflowing fields.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={cx(
        'book-page book-page--first h-full space-y-4 overflow-y-auto p-5 md:p-7',
        className,
      )}
    >
      {title ? (
        <div className="space-y-1">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="font-display pr-28 text-2xl leading-snug text-balance break-words"
          >
            {title}
          </h2>
          {!gameLocked && (
            <button
              type="button"
              onClick={changeGame}
              aria-describedby={gameError ? gameErrorId : undefined}
              data-focus-on-error={gameError ? '' : undefined}
              className="min-h-11 text-sm text-cocoa-soft underline underline-offset-2 hover:text-cocoa"
            >
              {t('book.new.changeGame')}
            </button>
          )}
          {gameError && <FieldError id={gameErrorId}>{gameError}</FieldError>}
          {chosen?.kind === 'catalog' && (
            <p className="text-sm text-cocoa-soft">{t('book.search.willAddNote')}</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="font-display pr-28 text-2xl leading-snug text-balance">
            {t('book.new.title')}
          </h2>
          <GameSearchCombobox
            ref={searchRef}
            collection={collection}
            onSelect={chooseGame}
            onGoToEntry={onGoToEntry}
            error={gameError}
          />
        </div>
      )}

      <CoverAndRating>
        {title && <GameCover game={{ title, coverUrl }} />}
        <RatingInput
          name="entry-rating"
          legend={t('book.fields.ratingGroup')}
          value={draft.rating}
          onChange={(value: Rating | undefined) => onChange('rating', value)}
          variant="sticker"
          className="sm:@min-[18rem]:flex-1"
        />
      </CoverAndRating>

      <div role="group" aria-label={t('book.captures')} className="grid grid-cols-3 gap-2 sm:gap-3">
        {captureSlots([]).map((src, index) => (
          <CaptureFrame key={index} n={index + 1} gameTitle={title ?? ''} src={src} />
        ))}
      </div>

      <TextField
        label={t('book.fields.review')}
        value={draft.review}
        onChange={(value) => onChange('review', value)}
        maxLength={TEXT_MAX}
        error={message(errors.review)}
      />
    </section>
  );
}
