import { useCallback, useRef, useState } from 'react';
import { useT } from '@/lib/i18n';
import { undoFailureKey } from '@/lib/removal';
import type { UndoNoticeApi } from './useUndoNotice';

export interface RemovalSpec {
  /** Removes it through the service. A rejection leaves everything as it was. */
  remove: () => Promise<unknown>;
  /** Brings it back through the service. */
  restore: () => Promise<unknown>;
  /** The notice after removing, e.g. "Entrada eliminada: Hades". */
  removedMessage: string;
  /**
   * What is announced after undoing. Leave it out when the caller announces the restored thing
   * itself (the book does, as it moves to the entry): the notice then just goes away.
   */
  restoredMessage?: string;
  /** What is said when the removal fails. */
  failMessage: string;
  /** Runs once the data shows the removal: move the book, the focus, close the dialog… */
  afterRemove?: () => void;
  /** Runs once the data shows the restored thing. */
  afterRestore?: () => void;
  /**
   * Lets the caller ask before an undo goes ahead, e.g. because it would leave a page being
   * written. It must call `go` to continue; if it never does, nothing is restored and "Deshacer"
   * can be pressed again.
   */
  guardRestore?: (go: () => void) => void;
}

/** What is needed to offer "Deshacer" for something that is already removed. */
export type OfferSpec = Pick<
  RemovalSpec,
  'restore' | 'removedMessage' | 'restoredMessage' | 'afterRestore' | 'guardRestore'
>;

interface UseRemovalOptions {
  /** Reads the data again without going back to `loading`. */
  reload: () => Promise<void>;
  notices: Pick<UndoNoticeApi, 'offerUndo' | 'fail' | 'announce' | 'dismiss'>;
}

/**
 * The same story for an entry in the book and a game in the Collection: remove it, read the data
 * again, offer to undo; undoing restores it, reads the data again and announces it. Pressing twice
 * does it once. Whatever fails leaves the data as it was and says so without blocking.
 *
 * `offer` is the second half on its own: for something that was removed somewhere else (a game's
 * page) and whose "Deshacer" is offered here.
 */
export function useRemoval({ reload, notices }: UseRemovalOptions) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const { offerUndo, fail, announce, dismiss } = notices;

  const offer = useCallback(
    (spec: OfferSpec) => {
      let undoing = false;
      const restoreNow = async () => {
        if (undoing) return;
        undoing = true;
        try {
          await spec.restore();
        } catch (error) {
          fail(t(undoFailureKey(error)));
          return;
        }
        try {
          await reload();
        } catch {
          fail(t('common.error'));
          return;
        }
        spec.afterRestore?.();
        if (spec.restoredMessage) announce(spec.restoredMessage);
        else dismiss();
      };
      const undo = () => {
        const { guardRestore } = spec;
        if (!guardRestore) return restoreNow();
        guardRestore(() => void restoreNow());
      };
      offerUndo(spec.removedMessage, undo);
    },
    [reload, offerUndo, fail, announce, dismiss, t],
  );

  const run = useCallback(
    async (spec: RemovalSpec): Promise<boolean> => {
      if (running.current) return false;
      running.current = true;
      setBusy(true);

      try {
        try {
          await spec.remove();
        } catch {
          fail(spec.failMessage);
          return false;
        }
        try {
          await reload();
        } catch {
          fail(t('common.error'));
          return false;
        }
        spec.afterRemove?.();
        offer(spec);
        return true;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [reload, offer, fail, t],
  );

  return { run, offer, busy };
}
