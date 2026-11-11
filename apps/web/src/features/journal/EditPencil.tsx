import { Pencil } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { BookIconButton } from './BookIconButton';

/** The small pencil next to the close button that starts editing the entry on show. */
export function EditPencil({ onClick, className }: { onClick: () => void; className?: string }) {
  const t = useT();
  return (
    <BookIconButton label={t('book.edit.editEntry')} onClick={onClick} className={className}>
      <Pencil aria-hidden="true" size={20} strokeWidth={2.5} />
    </BookIconButton>
  );
}
