import { useBlocker } from 'react-router-dom';

/**
 * While `dirty` is true, leaving the current view (sidebar, links, browser back) is held back
 * instead of happening. The view then shows its question and answers with `proceed` (go on to
 * where the player was heading) or `reset` (stay). Needs a data router, like the app's.
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  const blocker = useBlocker(dirty);
  return {
    blocked: blocker.state === 'blocked',
    proceed: () => blocker.proceed?.(),
    reset: () => blocker.reset?.(),
  };
}
