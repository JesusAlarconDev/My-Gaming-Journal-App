import { useMemo } from 'react';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLibrary } from '@/hooks/useLibrary';
import { useT } from '@/lib/i18n';
import { chronological } from '@/lib/library';
import { JournalBook } from './JournalBook';

export function JournalPage() {
  const t = useT();
  const library = useLibrary();
  useDocumentTitle(t('nav.journal'));
  // The book is read from the oldest entry to the newest, unlike the other views.
  const data = library.status === 'success' ? library.data : undefined;
  const items = useMemo(() => (data ? chronological(data.journal) : []), [data]);

  return (
    <>
      <PageHeader title={t('nav.journal')} description={t('journal.description')} />
      {library.status === 'loading' && <LoadingState />}
      {library.status === 'error' && <ErrorState />}
      {library.status === 'success' && (
        <JournalBook
          items={items}
          collection={library.data.collection}
          onSaved={() => library.reload()}
        />
      )}
    </>
  );
}
