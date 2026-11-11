import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLibrary } from '@/hooks/useLibrary';
import { useSampleData } from '@/hooks/useSampleData';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useT } from '@/lib/i18n';
import { chronological } from '@/lib/library';
import { JournalBook } from './JournalBook';

/** What the Collection sends along when it links here to write the entry of one of its games. */
function newEntryGameIdFrom(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('newEntryGameId' in state)) return undefined;
  return typeof state.newEntryGameId === 'string' ? state.newEntryGameId : undefined;
}

export function JournalPage() {
  const t = useT();
  const library = useLibrary();
  const sampleData = useSampleData();
  const navigate = useNavigate();
  const location = useLocation();
  useDocumentTitle(t('nav.journal'));

  // The state travels once: it is read at the first render and then cleared, so reloading the page
  // or coming back with "atrás" does not open the new page again.
  const [newEntryGameId] = useState(() => newEntryGameIdFrom(location.state));
  const hasState = newEntryGameIdFrom(location.state) !== undefined;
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
  const onSaved = useCallback(async () => {
    // Reloading keeps the book on screen: the state stays `success` while it is fetched again.
    await reload();
    // A full storage only shows up when writing, so ask again now.
    await refresh();
  }, [reload, refresh]);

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
      {library.status === 'error' && <ErrorState />}
      {library.status === 'success' && (
        <JournalBook
          items={items}
          collection={library.data.collection}
          onSaved={onSaved}
          startNewEntryFor={newEntryGameId}
          onDirtyChange={setDirty}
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
