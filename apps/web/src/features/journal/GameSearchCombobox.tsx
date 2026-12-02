import { useId, useMemo, useState, type KeyboardEvent, type Ref } from 'react';
import { TITLE_MAX, type CatalogSearchHit, type JournalEntry } from '@game-journal/contracts';
import { useCatalogSearch } from '@/hooks/useCatalogSearch';
import { mergeBookOptions } from '@/lib/catalogSearch';
import { cx } from '@/lib/cx';
import type { DraftGame } from '@/lib/entryDraft';
import { DEFAULT_SEARCH_LIMIT, searchGames } from '@/lib/gameSearch';
import { useActiveLocale, useT } from '@/lib/i18n';
import type { CollectionItem } from '@/lib/library';
import { FieldError } from './FieldError';

type Option =
  | { kind: 'game'; key: string; item: CollectionItem }
  | { kind: 'catalog'; key: string; hit: CatalogSearchHit }
  | { kind: 'create'; key: string; title: string };

interface GameSearchComboboxProps {
  collection: readonly CollectionItem[];
  /** The player chose a game of theirs, one of the catalogue, or typed a title for a new game. */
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
 * Enter chooses it and Escape closes the list, then clears the text. It offers the player's games
 * first and then the catalogue's, which are added when the entry is saved. A game that already has
 * an entry cannot get a second one, so choosing it goes to that entry instead. When no title of the
 * collection matches exactly there is also an option to add the typed title as a new game. If the
 * catalogue does not answer, the rest keeps working.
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
  // By key, not by position: the catalogue's results arrive later and move the options below them.
  const [activeKey, setActiveKey] = useState<string>();
  const [dismissed, setDismissed] = useState(false);

  const locale = useActiveLocale();
  const search = useMemo(
    () => searchGames(collection, query, DEFAULT_SEARCH_LIMIT, locale),
    [collection, query, locale],
  );
  const catalog = useCatalogSearch(query);
  const hits = catalog.status === 'success' ? catalog.hits : undefined;
  const merged = useMemo(
    () => mergeBookOptions(search.results, hits ?? [], collection),
    [search.results, hits, collection],
  );

  const mine: Option[] = merged.collection.map((item) => ({
    kind: 'game',
    key: item.game.id,
    item,
  }));
  const others: Option[] = merged.catalog
    .slice(0, DEFAULT_SEARCH_LIMIT)
    .map((hit) => ({ kind: 'catalog', key: `catalog-${hit.igdbId}`, hit }));
  const create: Option[] = search.canCreate
    ? [{ kind: 'create', key: 'create', title: search.createTitle }]
    : [];
  const options = [...mine, ...others, ...create];

  const open = !dismissed && query.trim() !== '' && options.length > 0;
  const active = open ? options.findIndex((option) => option.key === activeKey) : -1;
  const optionId = (key: string) => `${id}-option-${key}`;

  const reset = () => {
    setQuery('');
    setActiveKey(undefined);
    setDismissed(false);
  };

  const choose = (option: Option) => {
    reset();
    if (option.kind === 'create') onSelect({ kind: 'new', title: option.title });
    else if (option.kind === 'catalog') {
      const { igdbId, title, coverUrl } = option.hit;
      onSelect({ kind: 'catalog', igdbId, title, ...(coverUrl ? { coverUrl } : {}) });
    } else if (option.item.entry) onGoToEntry(option.item.entry);
    else onSelect({ kind: 'existing', gameId: option.item.game.id });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (query.trim() === '' || options.length === 0) return;
      event.preventDefault();
      if (!open) {
        setDismissed(false);
        setActiveKey(options[0]!.key);
      } else setActiveKey(options[(active + 1) % options.length]!.key);
    } else if (event.key === 'ArrowUp') {
      if (!open) return;
      event.preventDefault();
      setActiveKey(options[active <= 0 ? options.length - 1 : active - 1]!.key);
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
        setActiveKey(undefined);
      } else if (query !== '') {
        event.preventDefault();
        event.stopPropagation();
        reset();
      }
    }
  };

  const catalogStatus =
    catalog.status === 'loading'
      ? t('book.search.searchingCatalog')
      : catalog.status === 'error'
        ? t('book.search.catalogDown')
        : '';
  const found =
    others.length === 1
      ? t('catalog.resultsOne')
      : others.length > 1
        ? t('catalog.results', { count: others.length })
        : '';
  const announcement =
    query.trim() === ''
      ? ''
      : [
          search.results.length === 0
            ? t('book.search.noResults')
            : t('book.search.resultsCount', { count: search.results.length }),
          catalogStatus || found,
        ]
          .filter(Boolean)
          .join('. ');

  const renderOption = (option: Option) => (
    // The focus stays in the text field (aria-activedescendant), so options are not tab stops; the
    // keyboard works through the field, and the mouse clicks the options.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
    <div
      key={option.key}
      id={optionId(option.key)}
      role="option"
      aria-selected={option.key === activeKey}
      // Keep the focus in the field while an option is pressed, so the field does not blur first.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => choose(option)}
      className={cx(
        'cursor-pointer rounded-sm border-l-4 px-3 py-2',
        option.key === activeKey ? 'border-cocoa bg-orange/30' : 'border-transparent',
      )}
    >
      {option.kind === 'create' ? (
        <span className="font-semibold">
          {t('book.search.createGame', { title: option.title })}
        </span>
      ) : option.kind === 'catalog' ? (
        <>
          <span className="block font-semibold break-words">
            {option.hit.title}
            {option.hit.releaseYear && ` (${option.hit.releaseYear})`}
          </span>
          <span className="block text-sm text-cocoa-soft">{t('book.search.willAdd')}</span>
        </>
      ) : (
        <>
          <span className="block font-semibold break-words">{option.item.game.title}</span>
          <span className="block text-sm text-cocoa-soft">
            {option.item.entry
              ? `${t('book.search.inEntries')} · ${t('book.search.goToEntry')}`
              : t('book.search.inCollection')}
          </span>
        </>
      )}
    </div>
  );

  const group = (name: string, label: string, items: Option[]) =>
    items.length > 0 && (
      <div role="group" aria-labelledby={`${id}-${name}`}>
        <div
          id={`${id}-${name}`}
          role="presentation"
          className="px-3 pt-1 text-xs font-semibold tracking-wide text-cocoa-soft uppercase"
        >
          {label}
        </div>
        {items.map(renderOption)}
      </div>
    );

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
        aria-activedescendant={active >= 0 ? optionId(options[active]!.key) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        autoComplete="off"
        maxLength={TITLE_MAX}
        placeholder={t('book.search.placeholder')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveKey(undefined);
          setDismissed(false);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setDismissed(true)}
        className="book-field min-h-11"
      />
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={t('book.search.label')}
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-sm border border-cocoa-soft bg-paper p-1 shadow-paper-lift"
        >
          {group('mine', t('book.search.inCollection'), mine)}
          {group('catalog', t('book.search.fromCatalog'), others)}
          {create.map(renderOption)}
        </div>
      )}
      {/* Seen under the field; heard through the live region below. */}
      {query.trim() !== '' && catalogStatus && (
        <p aria-hidden="true" className="mt-1 text-sm text-cocoa-soft">
          {catalogStatus}
        </p>
      )}
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
