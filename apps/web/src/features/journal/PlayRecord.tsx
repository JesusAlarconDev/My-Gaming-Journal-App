import type { JournalEntry } from '@game-journal/contracts';
import { formatDate, formatPlaytime } from '@/lib/format';
import { useT } from '@/lib/i18n';

/**
 * When the player started and finished the game and how long they played. What was not written is
 * left out, and with nothing to show the block is not drawn at all. Days are shown as saved
 * (UTC), so they never shift with the reader's time zone.
 */
export function PlayRecord({ entry }: { entry: JournalEntry }) {
  const t = useT();
  const { startedAt, completedAt, playtimeMinutes } = entry;
  if (!startedAt && !completedAt && playtimeMinutes === undefined) return null;

  return (
    <ul className="space-y-0.5 text-sm text-cocoa-soft">
      {startedAt && <li>{t('book.playRecord.started', { date: formatDate(startedAt) })}</li>}
      {completedAt && <li>{t('book.playRecord.completed', { date: formatDate(completedAt) })}</li>}
      {playtimeMinutes !== undefined && (
        <li>{t('book.playRecord.playtime', { time: formatPlaytime(playtimeMinutes) })}</li>
      )}
    </ul>
  );
}
