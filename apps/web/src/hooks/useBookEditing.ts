import { useCallback, useRef, useState } from 'react';
import type { EntryCapture, JournalEntry } from '@game-journal/contracts';
import { unavailableCaptures } from '@/lib/captureFile';
import {
  draftFromEntry,
  draftToFields,
  draftToInput,
  emptyDraft,
  isDirty,
  todayLocal,
  validateDraft,
  type DraftErrors,
  type EntryDraft,
} from '@/lib/entryDraft';
import type { JournalItem } from '@/lib/library';
import { isServiceError } from '@/services';
import { useCaptureUploads } from './useCaptureUploads';
import { useJournalActions } from './useJournalActions';

/** What the book is doing: being read, being written on its new page, or editing an entry. */
export type EditingMode = 'reading' | 'new' | 'editing';

type Session =
  | { mode: 'reading' }
  | { mode: 'new'; initial: EntryDraft }
  | { mode: 'editing'; entryId: string; initial: EntryDraft };

const READING: Session = { mode: 'reading' };

const without = (draft: EntryDraft, ids: readonly string[]): EntryDraft => ({
  ...draft,
  captures: draft.captures.filter((capture) => !ids.includes(capture.id)),
});

interface UseBookEditingOptions {
  /**
   * Runs after an entry is saved and before the book goes back to reading it (e.g. to reload the
   * data), and after a saved capture is removed.
   */
  onSaved?: (entry: JournalEntry) => Promise<void> | void;
  /** The current local day as `YYYY-MM-DD`; only tests change it. */
  today?: () => string;
  /** Starts on the page of a new entry with this game already chosen (e.g. coming from the Collection). */
  initialNewGameId?: string;
}

/**
 * Everything about writing in the book that is not drawing: the mode, the draft, its errors, saving,
 * and the question "may I leave?". Anything that would leave the page being written goes through
 * `guard`: with nothing to lose it runs at once, otherwise it waits for `confirmLeave` or `stay`.
 */
export function useBookEditing({
  onSaved,
  today = todayLocal,
  initialNewGameId,
}: UseBookEditingOptions = {}) {
  const actions = useJournalActions();
  const [session, setSession] = useState<Session>(() =>
    initialNewGameId ? { mode: 'new', initial: emptyDraft(initialNewGameId) } : READING,
  );
  const [draft, setDraft] = useState<EntryDraft>(() => emptyDraft(initialNewGameId));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [pending, setPending] = useState<{ run: () => void } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const savingRef = useRef(false);
  // The session as of the last change, not as of the last render: an action kept by `guard` runs
  // right after `end()`, from a render that still saw the old session, and must see it as ended.
  const sessionRef = useRef<Session>(session);

  const addCapture = useCallback((capture: EntryCapture) => {
    setDraft((current) => ({ ...current, captures: [...current.captures, capture] }));
    setSaveFailed(false);
  }, []);
  const uploads = useCaptureUploads({ count: draft.captures.length, onUploaded: addCapture });
  const { reset: resetUploads, setError: setCaptureError, hasPending } = uploads;
  const removingCaptureRef = useRef(false);
  const [removingCapture, setRemovingCapture] = useState(false);

  const mode: EditingMode = session.mode;
  // An upload under way is also something to lose.
  const dirty =
    session.mode !== 'reading' && (uploads.isUploading || isDirty(session.initial, draft));

  const begin = useCallback(
    (next: Session, initial: EntryDraft) => {
      sessionRef.current = next;
      setSession(next);
      setDraft(initial);
      setErrors({});
      setSaveFailed(false);
      setPending(null);
      resetUploads();
    },
    [resetUploads],
  );

  const end = useCallback(() => {
    sessionRef.current = READING;
    setSession(READING);
    setDraft(emptyDraft());
    setErrors({});
    setSaveFailed(false);
    setPending(null);
    resetUploads();
  }, [resetUploads]);

  /** Opens the page of a new entry, with the game already chosen when one is given. Ignored while writing. */
  const startNew = useCallback(
    (gameId?: string) => {
      if (sessionRef.current.mode !== 'reading') return;
      const initial = emptyDraft(gameId);
      begin({ mode: 'new', initial }, initial);
    },
    [begin],
  );

  /** Starts editing an entry. Ignored while a new entry or another edit is in progress. */
  const startEdit = useCallback(
    (item: JournalItem) => {
      if (sessionRef.current.mode !== 'reading') return;
      const initial = draftFromEntry(item.entry);
      begin({ mode: 'editing', entryId: item.entry.id, initial }, initial);
    },
    [begin],
  );

  const setField = useCallback(<K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!(key in current)) return current;
      const rest = { ...current };
      delete rest[key as keyof DraftErrors];
      return rest;
    });
    setSaveFailed(false);
  }, []);

  /** Runs `action` now if nothing would be lost; otherwise keeps it until the player decides. */
  const guard = useCallback(
    (action: () => void) => {
      if (session.mode === 'reading') action();
      else if (!dirty) {
        end();
        action();
      } else setPending({ run: action });
    },
    [session.mode, dirty, end],
  );

  /** The player agreed to lose the changes: leave the page being written and do what was waiting. */
  const confirmLeave = useCallback(() => {
    const waiting = pending;
    end();
    waiting?.run();
  }, [pending, end]);

  /** The player chose to keep writing. */
  const stay = useCallback(() => setPending(null), []);

  /** "Descartar": leaves the page being written (asking first if there are changes), then `after`. */
  const discard = useCallback((after?: () => void) => guard(after ?? (() => {})), [guard]);

  /** Validates and saves. Resolves with the saved entry, or `undefined` if nothing was saved. */
  const save = useCallback(async (): Promise<JournalEntry | undefined> => {
    // An entry is saved with all its captures: not while one is still on its way.
    if (session.mode === 'reading' || savingRef.current || hasPending()) return undefined;

    const found = validateDraft(draft, today());
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return undefined;
    }
    const game = draft.game!;
    const captureIds = draft.captures.map((capture) => capture.id);

    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      let entry: JournalEntry;
      if (session.mode === 'new') {
        // A typed title or a catalogue game becomes the player's only now, so discarding leaves
        // nothing behind.
        if (game.kind === 'catalog') {
          const saved = await actions.createEntryFromCatalog(game.igdbId, draftToFields(draft));
          entry = saved.entry;
        } else {
          const gameId =
            game.kind === 'existing' ? game.gameId : (await actions.createGame(game.title)).id;
          entry = await actions.createEntry(draftToInput(draft, gameId));
        }
      } else {
        // The whole list, also when it is empty: it says which captures the entry keeps.
        entry = await actions.updateEntry(session.entryId, {
          ...draftToFields(draft),
          captureIds,
        });
      }
      try {
        await onSaved?.(entry);
      } catch {
        // The entry is saved; a failed refresh must not look like a failed save.
      }
      end();
      return entry;
    } catch (error) {
      const gone = unavailableCaptures(error, captureIds);
      if (gone.length > 0) {
        // They leave the draft (and what it is compared with), so saving again works.
        setDraft((current) => without(current, gone));
        const current = sessionRef.current;
        if (current.mode !== 'reading') {
          const next = { ...current, initial: without(current.initial, gone) };
          sessionRef.current = next;
          setSession(next);
        }
        setCaptureError({ key: 'book.captureErrors.unavailable' });
      } else if (isServiceError(error, 'duplicate_entry')) {
        setErrors({ game: { key: 'book.errors.duplicateEntry' } });
      } else {
        setSaveFailed(true);
      }
      return undefined;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [session, draft, today, actions, onSaved, end, hasPending, setCaptureError]);

  /**
   * Takes a capture out. One the saved entry has goes right away, saving nothing else of the draft;
   * one only uploaded leaves the draft. Resolves false when it could not be removed.
   */
  const removeCapture = useCallback(
    async (captureId: string): Promise<boolean> => {
      const started = sessionRef.current;
      if (started.mode === 'reading' || removingCaptureRef.current) return false;
      setCaptureError(undefined);
      const saved =
        started.mode === 'editing' &&
        started.initial.captures.some((capture) => capture.id === captureId);
      if (!saved) {
        setDraft((current) => without(current, [captureId]));
        return true;
      }

      removingCaptureRef.current = true;
      setRemovingCapture(true);
      try {
        const entry = await actions.removeCapture(started.entryId, captureId);
        const current = sessionRef.current;
        if (current.mode === 'editing' && current.entryId === started.entryId) {
          const next = { ...current, initial: without(current.initial, [captureId]) };
          sessionRef.current = next;
          setSession(next);
          setDraft((written) => without(written, [captureId]));
        }
        try {
          await onSaved?.(entry);
        } catch {
          // The capture is gone; a failed refresh must not look like a failed removal.
        }
        return true;
      } catch {
        setCaptureError({ key: 'book.captureErrors.removeFailed' });
        return false;
      } finally {
        removingCaptureRef.current = false;
        setRemovingCapture(false);
      }
    },
    [actions, onSaved, setCaptureError],
  );

  return {
    mode,
    /** The entry being edited, when `mode` is `editing`. */
    editingEntryId: session.mode === 'editing' ? session.entryId : undefined,
    /** The captures the entry being edited has saved. */
    savedCaptureIds:
      session.mode === 'editing' ? session.initial.captures.map((capture) => capture.id) : [],
    draft,
    errors,
    dirty,
    saving,
    /** True when the last save failed for a reason other than a field error; the draft is kept. */
    saveFailed,
    /** The uploads under way, their last error and how to add a file. */
    uploads: {
      pending: uploads.pending,
      isUploading: uploads.isUploading,
      error: uploads.error,
      added: uploads.added,
      add: uploads.add,
    },
    removeCapture,
    /** True while a saved capture is being removed. */
    removingCapture,
    /** True while a question about leaving waits for `confirmLeave` or `stay`. */
    confirming: pending !== null,
    startNew,
    startEdit,
    setField,
    guard,
    confirmLeave,
    stay,
    discard,
    save,
  };
}
