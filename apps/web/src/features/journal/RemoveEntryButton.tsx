import { Trash2 } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { BookIconButton } from './BookIconButton';

/** The trash button next to the small pencil that starts removing the entry on show. */
export function RemoveEntryButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  const t = useT();
  return (
    <BookIconButton label={t('book.remove.entry')} onClick={onClick} className={className}>
      <Trash2 aria-hidden="true" size={20} strokeWidth={2.5} />
    </BookIconButton>
  );
}
