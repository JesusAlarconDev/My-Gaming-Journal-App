import type { ReactNode } from 'react';
import { SquareArrowOutUpRight } from 'lucide-react';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';

function isHttps(href: string): boolean {
  try {
    return new URL(href).protocol === 'https:';
  } catch {
    return false;
  }
}

interface ExternalLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
}

/**
 * A link to another site: it opens in a new tab, says so, and gives that site neither a handle on
 * this one nor the address it came from. Anything that is not `https:` is not shown at all.
 */
export function ExternalLink({ href, children, className }: ExternalLinkProps) {
  const t = useT();
  if (!isHttps(href)) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cx('inline-flex items-center gap-1 underline underline-offset-4', className)}
    >
      {children}
      <SquareArrowOutUpRight aria-hidden="true" size={14} className="shrink-0" />
      <span className="sr-only">{t('common.opensInNewTab')}</span>
    </a>
  );
}
