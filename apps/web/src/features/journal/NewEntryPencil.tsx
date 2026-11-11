import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useT } from '@/lib/i18n';

interface NewEntryPencilProps {
  onClick: () => void;
  /** Already on the new page: the pencil stays in place and focusable, but does nothing. */
  inactive?: boolean;
}

/**
 * The floating pencil that starts a new entry, on the closed cover and on the open book alike.
 * It is a round button fixed to the corner, above the bottom navigation bar on small screens.
 */
export function NewEntryPencil({ onClick, inactive = false }: NewEntryPencilProps) {
  const t = useT();
  return (
    <Button
      aria-label={t('book.new.entry')}
      aria-disabled={inactive}
      onClick={() => {
        if (!inactive) onClick();
      }}
      className="book-pencil px-0! py-0! aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
    >
      <Pencil aria-hidden="true" size={24} strokeWidth={2.5} />
    </Button>
  );
}
