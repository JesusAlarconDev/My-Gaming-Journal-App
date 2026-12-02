import { useCallback } from 'react';
import { services } from '@/services';
import { useAsync } from './useAsync';

/** A catalogue game's page; once loaded, `undefined` data means the catalogue has no such game. */
export function useCatalogGame(igdbId: number | undefined) {
  const load = useCallback(
    async () => (igdbId === undefined ? undefined : services.catalog.getGame(igdbId)),
    [igdbId],
  );
  return useAsync(load);
}
