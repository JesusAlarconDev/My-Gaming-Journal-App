import { useEffect, useRef, useState } from 'react';
import { Image, LoaderCircle, Plus, X } from 'lucide-react';
import { CAPTURE_TYPES, type EntryCapture } from '@game-journal/contracts';
import { ImageViewer } from '@/components/ImageViewer';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { captureSlots } from '@/lib/book';
import type { CaptureError } from '@/lib/captureFile';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';
import { CaptureFrame, PolaroidFrame } from './CaptureFrame';

/** What writing captures needs besides the list the draft holds (`useBookEditing`). */
export interface CaptureEditing {
  /** One key per upload under way. */
  pending: readonly number[];
  error?: CaptureError;
  /** How many were added, to announce each one. */
  added: number;
  /** A saved capture is being removed. */
  removing: boolean;
  /** The captures the saved entry has: removing one of these is saved right away. */
  savedIds: readonly string[];
  onAdd: (file: File) => void;
  /** Resolves false when it could not be removed. */
  onRemove: (captureId: string) => Promise<boolean>;
}

interface EditCapturesProps {
  captures: readonly EntryCapture[];
  gameTitle: string;
  editing: CaptureEditing;
}

/**
 * The three captures of the page being written: the ones the entry has (each one can be seen big or
 * removed, after a question), the ones being uploaded, and the free slots, which open the file
 * chooser. Uploads and failures are announced below.
 */
export function EditCaptures({ captures, gameTitle, editing }: EditCapturesProps) {
  const t = useT();
  const { pending, error, added } = editing;
  const inputRef = useRef<HTMLInputElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const [viewing, setViewing] = useState<number>();
  // Whether it is saved is kept with the question, so its text does not change while removing.
  const [asked, setAsked] = useState<{ id: string; saved: boolean }>();
  const [focusSlot, setFocusSlot] = useState<{ index: number }>();

  // After removing: the capture that took its place, or the free slot.
  useEffect(() => {
    if (!focusSlot) return;
    const slots = groupRef.current?.querySelectorAll('[data-slot]');
    slots?.[focusSlot.index]?.querySelector('button')?.focus();
  }, [focusSlot]);

  const confirmRemove = async () => {
    if (!asked) return;
    const index = captures.findIndex((capture) => capture.id === asked.id);
    const removed = await editing.onRemove(asked.id);
    setAsked(undefined);
    if (removed) setFocusSlot({ index });
  };

  return (
    <div>
      <div
        ref={groupRef}
        role="group"
        aria-label={t('book.captures')}
        className="grid grid-cols-3 gap-2 sm:gap-3"
      >
        {captureSlots(captures).map((capture, index) => {
          const n = index + 1;
          const uploading = !capture && index < captures.length + pending.length;
          return (
            <div key={capture?.id ?? `slot-${n}`} data-slot="" className="relative min-w-0">
              {capture ? (
                <>
                  <CaptureFrame
                    n={n}
                    gameTitle={gameTitle}
                    src={capture.thumbUrl}
                    onOpen={() => setViewing(index)}
                  />
                  <button
                    type="button"
                    aria-label={t('book.captureRemove', { n })}
                    onClick={() =>
                      setAsked({ id: capture.id, saved: editing.savedIds.includes(capture.id) })
                    }
                    // 32px to see; the pseudo-element brings what can be pressed to 44px.
                    className={cx(
                      'absolute -top-2.5 -right-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-cocoa/25 bg-paper text-cocoa shadow-paper transition-colors before:absolute before:-inset-1.5 hover:bg-rose',
                      n % 2 ? 'motion-safe:rotate-6' : 'motion-safe:-rotate-6',
                    )}
                  >
                    <X aria-hidden="true" size={18} strokeWidth={2.5} />
                  </button>
                </>
              ) : uploading ? (
                <PolaroidFrame n={n}>
                  <span
                    aria-busy="true"
                    className="flex h-full w-full flex-col items-center justify-center gap-1 bg-sage/30 text-sage-deep"
                  >
                    <LoaderCircle
                      aria-hidden="true"
                      size={26}
                      className="motion-safe:animate-spin"
                    />
                    {/* Without motion the ring does not turn, so the words say what is going on. */}
                    <span className="text-xs motion-safe:sr-only">
                      {t('book.captureUploadingShort')}
                    </span>
                  </span>
                </PolaroidFrame>
              ) : (
                <button
                  type="button"
                  aria-label={t('book.captureAdd', { n })}
                  onClick={() => inputRef.current?.click()}
                  className="group block w-full cursor-pointer rounded-sm"
                >
                  <PolaroidFrame n={n}>
                    <span
                      aria-hidden="true"
                      className="flex h-full w-full items-center justify-center bg-sage/30 text-sage-deep transition-colors group-hover:bg-sage/50 group-focus-visible:bg-sage/50"
                    >
                      {/* The "+" shows on hover and focus; a finger has no hover, so always there. */}
                      <Image
                        size={24}
                        className="group-hover:hidden group-focus-visible:hidden pointer-coarse:hidden"
                      />
                      <Plus
                        size={30}
                        strokeWidth={2.5}
                        className="hidden group-hover:block group-focus-visible:block pointer-coarse:block"
                      />
                    </span>
                  </PolaroidFrame>
                </button>
              )}
            </div>
          );
        })}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={CAPTURE_TYPES.join(',')}
        hidden
        tabIndex={-1}
        data-testid="capture-file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that choosing the same file again counts as a change.
          event.target.value = '';
          if (file) editing.onAdd(file);
        }}
      />
      <div aria-live="polite" className="text-center text-sm">
        <p className="sr-only">
          {pending.length > 0
            ? t('book.captureUploading')
            : added > 0 && !error
              ? t('book.captureAdded')
              : ''}
        </p>
        {error && <p className="mt-2 font-semibold text-rose-deep">{t(error.key, error.params)}</p>}
      </div>

      {viewing !== undefined && captures[viewing] && (
        <ImageViewer
          label={t('book.captureViewer', { title: gameTitle })}
          urls={captures.map((capture) => capture.url)}
          index={viewing}
          altFor={(n) => t('book.captureAlt', { n, title: gameTitle })}
          onChange={setViewing}
          onClose={() => setViewing(undefined)}
        />
      )}
      <ConfirmDialog
        open={asked !== undefined}
        destructive
        busy={editing.removing}
        title={t('book.captureConfirm.title')}
        description={t(asked?.saved ? 'book.captureConfirm.saved' : 'book.captureConfirm.unsaved')}
        confirmLabel={t('book.captureConfirm.confirm')}
        cancelLabel={t('book.captureConfirm.cancel')}
        onConfirm={confirmRemove}
        onCancel={() => setAsked(undefined)}
      />
    </div>
  );
}
