import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMenu } from '@/hooks/useMenu';
import { useSession } from '@/hooks/useSession';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';

const ITEM =
  'flex min-h-11 w-full items-center gap-2 rounded px-3 text-left text-sm font-semibold text-cocoa hover:bg-cream';

/**
 * The greeting of the header, which opens the account menu: the profile and signing out (RF-29).
 * It behaves as every menu of the app (`useMenu`).
 */
export function AccountMenu({ name }: { name: string }) {
  const t = useT();
  const menu = useMenu();
  const navigate = useNavigate();
  const { logout } = useSession();

  const goToProfile = () => {
    menu.close(false);
    void navigate('/profile');
  };

  // Once signed out, the app goes to the sign-in page by itself (`RequireSession`).
  const signOut = () => {
    menu.close(false);
    void logout();
  };

  return (
    <div {...menu.container} className="relative">
      <button
        {...menu.button}
        className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-hand text-2xl transition-colors hover:bg-cocoa/10"
      >
        {t('app.greeting', { name })}
        <ChevronDown
          aria-hidden="true"
          size={18}
          className={cx('motion-safe:transition-transform', menu.open && 'rotate-180')}
        />
      </button>
      {menu.open && (
        <div
          {...menu.menu}
          aria-label={t('app.accountMenu.label')}
          className="absolute top-full right-0 z-20 mt-1 w-max max-w-[calc(100vw-2rem)] rounded-card bg-paper p-1 shadow-paper-lift ring-1 ring-cocoa/10"
        >
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={goToProfile}
            className={ITEM}
          >
            <UserRound aria-hidden="true" size={18} />
            {t('app.accountMenu.profile')}
          </button>
          <button type="button" role="menuitem" tabIndex={-1} onClick={signOut} className={ITEM}>
            <LogOut aria-hidden="true" size={18} />
            {t('app.accountMenu.logout')}
          </button>
        </div>
      )}
    </div>
  );
}
