import { useCallback } from 'react';
import { services } from '@/services';
import { useAsync } from './useAsync';

const loadStatus = () => services.sandbox.getStatus();

/**
 * The sample-data service of the mock: whether changes are kept after closing the page, and how
 * to go back to the sample data. `persistent` is true until the service says otherwise, so the
 * warning never flashes while the answer is on its way.
 */
export function useSampleData() {
  const status = useAsync(loadStatus);
  const { reload } = status;

  /** Asks the service again, e.g. after saving, since a full storage only shows up on writing. */
  const refresh = useCallback(() => reload().catch(() => {}), [reload]);

  /** Removes everything the player created or edited. Rejects if the service fails. */
  const reset = useCallback(async () => {
    await services.sandbox.resetSampleData();
    await refresh();
  }, [refresh]);

  return {
    persistent: status.status === 'success' ? status.data.persistent : true,
    refresh,
    reset,
  };
}
