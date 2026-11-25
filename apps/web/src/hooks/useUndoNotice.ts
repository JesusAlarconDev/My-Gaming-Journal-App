import { useCallback, useRef, useState } from 'react';

/**
 * What the notice says. `undo` offers to take back a removal; `error` says something failed; `info`
 * is only announced (it is not drawn), e.g. "restored" after an undo.
 */
export type Notice =
  | { id: number; kind: 'undo'; message: string; undo: () => Promise<void> | void }
  | { id: number; kind: 'error'; message: string }
  | { id: number; kind: 'info'; message: string };

/**
 * The single notice of a view. A new one replaces the old one, so only the last removal can be
 * undone. It lives in the view that uses it, so changing view or reloading the page drops it.
 */
export function useUndoNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const counter = useRef(0);

  const show = useCallback((make: (id: number) => Notice) => {
    counter.current += 1;
    setNotice(make(counter.current));
  }, []);

  const offerUndo = useCallback(
    (message: string, undo: () => Promise<void> | void) =>
      show((id) => ({ id, kind: 'undo', message, undo })),
    [show],
  );
  const fail = useCallback(
    (message: string) => show((id) => ({ id, kind: 'error', message })),
    [show],
  );
  const announce = useCallback(
    (message: string) => show((id) => ({ id, kind: 'info', message })),
    [show],
  );
  const dismiss = useCallback(() => setNotice(null), []);

  return { notice, offerUndo, fail, announce, dismiss };
}

export type UndoNoticeApi = ReturnType<typeof useUndoNotice>;
