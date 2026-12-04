import { useCallback, useRef, useState } from 'react';
import { CAPTURE_LIMIT, type EntryCapture } from '@game-journal/contracts';
import { captureError, checkChosenFile, type CaptureError } from '@/lib/captureFile';
import { prepareCapture } from '@/lib/prepareCapture';
import { ServiceError } from '@/services';
import { useJournalActions } from './useJournalActions';

interface UseCaptureUploadsOptions {
  /** How many captures the draft already has. */
  count: number;
  /** An upload finished: the capture goes into the draft. */
  onUploaded: (capture: EntryCapture) => void;
}

/**
 * The uploads under way while an entry is written: each one takes a slot until it ends. `reset`
 * (leaving the page) forgets them, so an upload that ends later is ignored; the file stays loose on
 * the server, which removes it on its own.
 */
export function useCaptureUploads({ count, onUploaded }: UseCaptureUploadsOptions) {
  const actions = useJournalActions();
  const [pending, setPending] = useState<readonly number[]>([]);
  // The same list, readable right after changing it (two files chosen before the next render).
  const pendingRef = useRef<readonly number[]>([]);
  const [error, setError] = useState<CaptureError>();
  /** How many were added, to announce each one. */
  const [added, setAdded] = useState(0);
  const lastKey = useRef(0);
  const generation = useRef(0);

  const update = useCallback((next: readonly number[]) => {
    pendingRef.current = next;
    setPending(next);
  }, []);

  /** Uploads a chosen file. Ignored when every slot is taken. */
  const add = useCallback(
    async (file: File): Promise<void> => {
      if (count + pendingRef.current.length >= CAPTURE_LIMIT) return;
      const refused = checkChosenFile(file);
      if (refused) {
        setError(captureError(new ServiceError(refused, 'The chosen file cannot be uploaded')));
        return;
      }
      setError(undefined);
      const mine = generation.current;
      const key = (lastKey.current += 1);
      update([...pendingRef.current, key]);
      try {
        const capture = await actions.uploadCapture(await prepareCapture(file));
        if (mine !== generation.current) return;
        onUploaded(capture);
        setAdded((total) => total + 1);
      } catch (reason) {
        if (mine === generation.current) setError(captureError(reason));
      } finally {
        if (mine === generation.current) {
          update(pendingRef.current.filter((other) => other !== key));
        }
      }
    },
    [actions, count, onUploaded, update],
  );

  const reset = useCallback(() => {
    generation.current += 1;
    update([]);
    setError(undefined);
    setAdded(0);
  }, [update]);

  /** True while some upload is under way, as of now rather than as of the last render. */
  const hasPending = useCallback(() => pendingRef.current.length > 0, []);

  return {
    /** One key per upload under way, in the order they started. */
    pending,
    isUploading: pending.length > 0,
    error,
    /** Shows (or, with nothing, clears) a message about the captures. */
    setError,
    added,
    add,
    reset,
    hasPending,
  };
}
