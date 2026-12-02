import { ExternalLink } from '@/components/ui/ExternalLink';
import { useT } from '@/lib/i18n';

/**
 * The foot of every page with a session: where the game data comes from, which IGDB asks to say.
 * On small screens it leaves room under it for the bottom navigation bar.
 */
export function AppFooter() {
  const t = useT();
  return (
    <footer className="px-6 pt-2 pb-24 text-sm text-cocoa-soft md:px-10 md:pb-6">
      <p>
        {t('footer.attribution')}{' '}
        <ExternalLink href="https://www.igdb.com" className="min-h-11 font-semibold">
          IGDB.com
        </ExternalLink>
      </p>
    </footer>
  );
}
