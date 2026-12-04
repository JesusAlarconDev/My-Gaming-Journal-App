import { TriangleAlert } from 'lucide-react';
import { useT, type TranslationKey } from '@/lib/i18n';
import { isServiceError } from '@/services/errors';

/** What went wrong, as the player can understand it: the server failed, or it cannot be reached. */
function messageKey(error: unknown): TranslationKey {
  if (isServiceError(error, 'internal')) return 'common.serverError';
  if (isServiceError(error, 'network')) return 'common.networkError';
  if (isServiceError(error, 'provider_unavailable')) return 'common.catalogError';
  if (isServiceError(error, 'storage_unavailable')) return 'common.storageError';
  return 'common.error';
}

export function ErrorState({ error }: { error?: unknown }) {
  const t = useT();
  return (
    <div
      role="alert"
      className="flex w-fit max-w-xl items-center gap-3 rounded-card bg-rose/25 px-5 py-4 text-rose-deep"
    >
      <TriangleAlert aria-hidden="true" size={20} className="shrink-0" />
      {t(messageKey(error))}
    </div>
  );
}
