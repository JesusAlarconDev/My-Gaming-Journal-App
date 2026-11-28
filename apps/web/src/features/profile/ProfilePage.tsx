import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatsGrid } from '@/components/StatsGrid';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLibrary } from '@/hooks/useLibrary';
import { useSampleData } from '@/hooks/useSampleData';
import { formatDate } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { LanguageSection } from './LanguageSection';

type ResetResult = 'done' | 'error' | null;

export function ProfilePage() {
  const t = useT();
  const user = useCurrentUser();
  const library = useLibrary();
  const sampleData = useSampleData();
  useDocumentTitle(t('nav.profile'));

  const [asking, setAsking] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [result, setResult] = useState<ResetResult>(null);

  const { reload } = library;
  const { reset } = sampleData;
  const restore = async () => {
    setAsking(false);
    setResetting(true);
    setResult(null);
    try {
      await reset();
      // The numbers above come from what the player wrote: read them again.
      await reload();
      setResult('done');
    } catch {
      setResult('error');
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <PageHeader title={t('nav.profile')} description={t('profile.description')} />
      <div className="space-y-10">
        {user.status === 'loading' && <LoadingState />}
        {user.status === 'error' && <ErrorState error={user.error} />}
        {user.status === 'success' && (
          <Card className="flex items-center gap-5">
            <div
              aria-hidden="true"
              className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-sage/40 font-display text-4xl text-sage-deep"
            >
              {user.data.displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-2xl">{user.data.displayName}</h2>
              <p className="text-cocoa-soft">
                {t('profile.memberSince', { date: formatDate(user.data.createdAt) })}
              </p>
            </div>
          </Card>
        )}
        <section aria-labelledby="profile-stats-title">
          <h2 id="profile-stats-title" className="mb-4 font-display text-2xl">
            {t('profile.statsTitle')}
          </h2>
          {library.status === 'loading' && <LoadingState />}
          {library.status === 'error' && <ErrorState error={library.error} />}
          {library.status === 'success' && (
            <StatsGrid stats={library.data.stats} includeAverageRating />
          )}
        </section>
        <LanguageSection />
        <section aria-labelledby="profile-sample-title">
          <h2 id="profile-sample-title" className="mb-2 font-display text-2xl">
            {t('sampleData.title')}
          </h2>
          <p className="mb-4 text-cocoa-soft">{t('sampleData.description')}</p>
          <Button
            variant="secondary"
            aria-disabled={resetting}
            onClick={() => {
              if (!resetting) setAsking(true);
            }}
          >
            {t('sampleData.reset')}
          </Button>
          {/* Announced when it appears, not before: it is empty until there is something to say. */}
          <p aria-live="polite" className="mt-3 text-sm text-cocoa-soft">
            {result === 'done' ? t('sampleData.done') : ''}
          </p>
          {result === 'error' && (
            <p role="alert" className="mt-3 text-sm font-semibold text-rose-deep">
              {t('sampleData.error')}
            </p>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={asking}
        title={t('sampleData.confirmTitle')}
        description={t('sampleData.confirmDescription')}
        confirmLabel={t('sampleData.confirm')}
        cancelLabel={t('sampleData.cancel')}
        onConfirm={restore}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
