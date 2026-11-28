import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { useBookmarks } from '@/hooks/useBookmarks';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLibrary } from '@/hooks/useLibrary';
import { useSampleData } from '@/hooks/useSampleData';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useT } from '@/lib/i18n';
import { readJournalTarget } from '@/lib/journalTarget';
import { chronological } from '@/lib/library';
import { JournalBook } from './JournalBook';

export function JournalPage() {
  const t = useT();
  const library = useLibrary();
  const bookmarks = useBookmarks();
  const sampleData = useSampleData();
  const navigate = useNavigate();
  const location = useLocation();
  useDocumentTitle(t('nav.journal'));

  // What the Collection asks for (write a game's entry, or open the one it has) travels once: it is
  // read at the first render and then cleared, so reloading the page or coming back with "atrás"
  // does not open it again.
  const [target] = useState(() => readJournalTarget(location.state));
  const hasState = readJournalTarget(location.state) !== undefined;
  useEffect(() => {
    if (hasState) navigate(location.pathname, { replace: true, state: null });
  }, [hasState, navigate, location.pathname]);

  const [dirty, setDirty] = useState(false);
  const leaving = useUnsavedChangesGuard(dirty);

  // The book is read from the oldest entry to the newest, unlike the other views.
  const data = library.status === 'success' ? library.data : undefined;
  const items = useMemo(() => (data ? chronological(data.journal) : []), [data]);

  const { reload } = library;
  const { refresh } = sampleData;
  const reloadBookmarks = bookmarks.reload;
  // After saving, removing or restoring an entry.
  const onChanged = useCallback(async () => {
    // Reloading keeps the book on screen: the state stays `success` while it is fetched again.
    await reload();
    // Removing an entry takes its bookmark with it. The book works without bookmarks, so a failure
    // here is not the page's.
    await reloadBookmarks().catch(() => {});
    // A full storage only shows up when writing, so ask again now.
    await refresh();
  }, [reload, refresh, reloadBookmarks]);

  return (
    <>
      <PageHeader title={t('nav.journal')} description={t('journal.description')} />
      {!sampleData.persistent && (
        <p className="mb-5 flex items-start gap-2 rounded-card bg-orange/20 px-4 py-3 text-sm">
          <TriangleAlert
            aria-hidden="true"
            size={18}
            className="mt-0.5 shrink-0 text-orange-deep"
          />
          {t('sampleData.notPersistent')}
        </p>
      )}
      {library.status === 'loading' && <LoadingState />}
      {library.status === 'error' && <ErrorState error={library.error} />}
      {library.status === 'success' && (
        <JournalBook
          items={items}
          collection={library.data.collection}
          onSaved={onChanged}
          onChanged={onChanged}
          startNewEntryFor={target?.kind === 'new' ? target.gameId : undefined}
          openEntryFor={target?.kind === 'open' ? target.gameId : undefined}
          onDirtyChange={setDirty}
          // Without its bookmarks (still loading, or they failed) the book simply has none.
          {...(bookmarks.status === 'success' && {
            bookmarks: bookmarks.bookmarks,
            onAddBookmark: bookmarks.add,
            onUpdateBookmark: bookmarks.update,
            onRemoveBookmark: bookmarks.remove,
          })}
        />
      )}
      <ConfirmDialog
        open={leaving.blocked}
        title={t('book.confirm.title')}
        description={t('book.confirm.description')}
        confirmLabel={t('book.confirm.discard')}
        cancelLabel={t('book.confirm.stay')}
        onConfirm={leaving.proceed}
        onCancel={leaving.reset}
      />
    </>
  );
}
