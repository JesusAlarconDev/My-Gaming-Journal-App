import { useId, useState, type RefObject } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ChipGroup, type ChipOption } from '@/components/ui/ChipGroup';
import {
  COLLECTION_SORTS,
  STATUS_FILTERS,
  type CollectionQuery,
  type CollectionSort,
  type StatusFilter,
  type GenreOption,
} from '@/lib/collectionView';
import { cx } from '@/lib/cx';
import { useT, type TranslationKey } from '@/lib/i18n';

const STATUS_LABELS: Record<StatusFilter, TranslationKey> = {
  all: 'collection.status.all',
  playing: 'status.playing',
  completed: 'status.completed',
  backlog: 'status.backlog',
  abandoned: 'status.abandoned',
  on_hold: 'status.on_hold',
  none: 'collection.status.none',
};

const SORT_LABELS: Record<CollectionSort, TranslationKey> = {
  default: 'collection.sort.default',
  'title-asc': 'collection.sort.titleAsc',
  'title-desc': 'collection.sort.titleDesc',
  rating: 'collection.sort.rating',
  recent: 'collection.sort.recent',
};

interface CollectionFiltersProps {
  query: CollectionQuery;
  /** The genres of the collection, for the select. */
  genres: readonly GenreOption[];
  /** How many games fit the query, and how many there are in all. */
  shown: number;
  total: number;
  /** How many of the filters in the panel are set (the search does not count). */
  activeFilters: number;
  /** True when nothing narrows or reorders the collection. */
  isDefault: boolean;
  onSearch: (q: string) => void;
  onStatus: (status: StatusFilter) => void;
  onGenre: (genre: string) => void;
  onSort: (sort: CollectionSort) => void;
  onClear: () => void;
  /** The search box, so the page can also send the focus there (e.g. after clearing from the empty state). */
  searchRef: RefObject<HTMLInputElement | null>;
}

/**
 * The search box, the folding panel with the filters (state, order, genre), the count of games shown
 * and the button to clear everything. It knows nothing of the address: the page feeds it the query.
 * The search, the count and "Limpiar filtros" are always in view; the panel starts folded unless a
 * filter is already set, and its controls cannot be reached while it is folded.
 */
export function CollectionFilters({
  query,
  genres,
  shown,
  total,
  activeFilters,
  isDefault,
  onSearch,
  onStatus,
  onGenre,
  onSort,
  onClear,
  searchRef,
}: CollectionFiltersProps) {
  const t = useT();
  const panelId = useId();
  const [open, setOpen] = useState(activeFilters > 0);

  const statusOptions: ChipOption<StatusFilter>[] = STATUS_FILTERS.map((value) => ({
    value,
    label: t(STATUS_LABELS[value]),
  }));
  const sortOptions: ChipOption<CollectionSort>[] = COLLECTION_SORTS.map((value) => ({
    value,
    label: t(SORT_LABELS[value]),
  }));

  const toggleLabel = open
    ? t('collection.filters.hide')
    : activeFilters > 0
      ? t('collection.filters.showActive', { count: activeFilters })
      : t('collection.filters.show');

  const clear = () => {
    onClear();
    searchRef.current?.focus();
  };

  return (
    <div className="mb-6 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div role="search" className="min-w-0 flex-1 basis-64">
          <label htmlFor={`${panelId}-search`} className="mb-1 block text-sm font-semibold">
            {t('collection.search.label')}
          </label>
          <input
            ref={searchRef}
            id={`${panelId}-search`}
            type="search"
            value={query.q}
            placeholder={t('collection.search.placeholder')}
            onChange={(event) => onSearch(event.target.value)}
            className="min-h-11 w-full rounded-full border border-cocoa bg-paper px-5 text-sm text-cocoa placeholder:text-cocoa-soft"
          />
        </div>
        <Button
          variant="secondary"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
        >
          <SlidersHorizontal aria-hidden="true" size={18} />
          {toggleLabel}
          <ChevronDown
            aria-hidden="true"
            size={18}
            className={cx('motion-safe:transition-transform', open && 'rotate-180')}
          />
        </Button>
      </div>

      {/* `hidden` keeps the folded controls out of the tab order and away from screen readers. */}
      <div id={panelId} hidden={!open}>
        <div className="space-y-4 rounded-card border border-cocoa/20 bg-paper/70 p-4">
          <ChipGroup
            name="collection-status"
            legend={t('collection.status.legend')}
            options={statusOptions}
            value={query.status}
            onChange={onStatus}
          />
          <ChipGroup
            name="collection-sort"
            legend={t('collection.sort.legend')}
            options={sortOptions}
            value={query.sort}
            onChange={onSort}
          />
          <div>
            <label htmlFor={`${panelId}-genre`} className="mb-1 block text-sm font-semibold">
              {t('collection.genre.label')}
            </label>
            <select
              id={`${panelId}-genre`}
              value={query.genre}
              disabled={genres.length === 0}
              onChange={(event) => onGenre(event.target.value)}
              className="min-h-11 w-full max-w-xs rounded-full border border-cocoa bg-paper px-4 text-sm font-semibold text-cocoa disabled:opacity-50"
            >
              <option value="">{t('collection.genre.all')}</option>
              {genres.map((genre) => (
                <option key={genre.value} value={genre.value}>
                  {genre.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="text-sm text-cocoa-soft">
          {t(total === 1 ? 'collection.countOne' : 'collection.count', { shown, total })}
        </p>
        {!isDefault && (
          <Button variant="ghost" onClick={clear}>
            {t('collection.filters.clear')}
          </Button>
        )}
      </div>
    </div>
  );
}
