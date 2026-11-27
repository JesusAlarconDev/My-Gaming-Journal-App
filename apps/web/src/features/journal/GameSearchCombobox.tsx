import { useId, useMemo, useState, type KeyboardEvent, type Ref } from 'react';
import { TITLE_MAX, type JournalEntry } from '@game-journal/contracts';
import { cx } from '@/lib/cx';
import type { DraftGame } from '@/lib/entryDraft';
import { DEFAULT_SEARCH_LIMIT, searchGames } from '@/lib/gameSearch';
import { useActiveLocale, useT } from '@/lib/i18n';
import type { CollectionItem } from '@/lib/library';
import { FieldError } from './FieldError';

type Option = { kind: 'game'; item: CollectionItem } | { kind: 'create'; title: string };

interface GameSearchComboboxProps {
  collection: readonly CollectionItem[];
  /** The player chose a game of the catalogue, or typed a title that becomes a new game. */
  onSelect: (game: DraftGame) => void;
  /** The player chose a game that already has an entry: take them to it. */
  onGoToEntry: (entry: JournalEntry) => void;
  /** Already translated; marks the field as invalid and is read with it. */
  error?: string;
  ref?: Ref<HTMLInputElement>;
}

/**
 * Search box for the game of a new entry, following the ARIA 1.2 combobox pattern: the focus stays
 * in the text field and the arrow keys move a highlighted option (`aria-activedescendant`).
 * Enter chooses it and Escape closes the list, then clears the text. A game that already has an
 * entry cannot get a second one, so choosing it goes to that entry instead. When no title matches
 * exactly there is also an option to add the typed title as a new game.
 */
export function GameSearchCombobox({
  collection,
  onSelect,
  onGoToEntry,
  error,
  ref,
}: GameSearchComboboxProps) {
  const t = useT();
  const id = useId();
  const listId = `${id}-list`;
  const errorId = `${id}-error`;
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dismissed, setDismissed] = useState(false);

  const locale = useActiveLocale();
  const search = useMemo(
    () => searchGames(collection, query, DEFAULT_SEARCH_LIMIT, locale),
    [collection, query, locale],
  );
  const options: Option[] = useMemo(
    () => [
      ...search.results.map((item): Option => ({ kind: 'game', item })),
      ...(search.canCreate ? [{ kind: 'create', title: search.createTitle } as const] : []),
    ],
    [search],
  );
  const open = !dismissed && query.trim() !== '' && options.length > 0;
  const active = open && activeIndex < options.length ? activeIndex : -1;
  const optionId = (index: number) => `${id}-option-${index}`;

  const reset = () => {
    setQuery('');
    setActiveIndex(-1);
    setDismissed(false);
  };

  const choose = (option: Option) => {
    reset();
    if (option.kind === 'create') onSelect({ kind: 'new', title: option.title });
    else if (option.item.entry) onGoToEntry(option.item.entry);
    else onSelect({ kind: 'existing', gameId: option.item.game.id });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (query.trim() === '' || options.length === 0) return;
      event.preventDefault();
      if (!open) {
        setDismissed(false);
        setActiveIndex(0);
      } else setActiveIndex((active + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      if (!open) return;
      event.preventDefault();
      setActiveIndex(active <= 0 ? options.length - 1 : active - 1);
    } else if (event.key === 'Enter') {
      const option = options[active];
      if (!open || !option) return;
      event.preventDefault();
      choose(option);
    } else if (event.key === 'Escape') {
      if (open) {
        // Only the list closes: Escape must not also reach whatever is behind this field.
        event.preventDefault();
        event.stopPropagation();
        setDismissed(true);
        setActiveIndex(-1);
      } else if (query !== '') {
        event.preventDefault();
        event.stopPropagation();
        reset();
      }
    }
  };

  const announcement =
    query.trim() === ''
      ? ''
      : search.results.length === 0
        ? t('book.search.noResults')
        : t('book.search.resultsCount', { count: search.results.length });

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {t('book.search.label')}
      </label>
      <input
        ref={ref}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? optionId(active) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        autoComplete="off"
        maxLength={TITLE_MAX}
        placeholder={t('book.search.placeholder')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(-1);
          setDismissed(false);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setDismissed(true)}
        className="book-field min-h-11"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('book.search.label')}
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-sm border border-cocoa-soft bg-paper p-1 shadow-paper-lift"
        >
          {options.map((option, index) => (
            // The focus stays in the text field (aria-activedescendant), so options are not tab
            // stops; the keyboard works through the field, and the mouse clicks the options.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events
            <li
              key={option.kind === 'create' ? 'create' : option.item.game.id}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              // Keep the focus in the field while an option is pressed, so the field does not blur first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
              className={cx(
                'cursor-pointer rounded-sm border-l-4 px-3 py-2',
                index === active ? 'border-cocoa bg-orange/30' : 'border-transparent',
              )}
            >
              {option.kind === 'create' ? (
                <span className="font-semibold">
                  {t('book.search.createGame', { title: option.title })}
                </span>
              ) : (
                <>
                  <span className="block font-semibold break-words">{option.item.game.title}</span>
                  {option.item.entry && (
                    <span className="block text-sm text-cocoa-soft">
                      {t('book.search.inEntries')} · {t('book.search.goToEntry')}
                    </span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
