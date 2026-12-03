import type { ReactNode } from 'react';

/**
 * The cover of a game with its rating on a first page of the book: side by side, or on phones and
 * narrow pages the cover on top, bigger, and the rating under it. The five stars stay in one row
 * either way, so they shrink instead of wrapping.
 */
export function CoverAndRating({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 sm:@min-[18rem]:flex-row sm:@min-[18rem]:items-end sm:@min-[18rem]:gap-4">
        {children}
      </div>
    </div>
  );
}
