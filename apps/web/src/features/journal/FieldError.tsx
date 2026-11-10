import type { ReactNode } from 'react';

/**
 * The text under a field that did not validate. The field points to it with `aria-describedby`,
 * so it is read when the focus lands there; the colour is never the only sign.
 */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1 text-sm font-semibold text-rose-deep">
      {children}
    </p>
  );
}
