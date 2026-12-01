import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useSession } from '@/hooks/useSession';
import { useT } from '@/lib/i18n';
import { ChangePasswordForm } from './ChangePasswordForm';

/** The player's account: their email, the password, and signing out (RF-23). */
export function AccountSection() {
  const t = useT();
  const { session, logout, logoutAll } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Once signed out the app goes to the sign-in page by itself (`RequireSession`).
  const signOutEverywhere = () => {
    setBusy(true);
    setFailed(false);
    logoutAll().catch(() => {
      setBusy(false);
      setConfirming(false);
      setFailed(true);
    });
  };

  return (
    <section aria-labelledby="profile-account-title" className="space-y-8">
      <h2 id="profile-account-title" className="font-display text-2xl">
        {t('profile.account.title')}
      </h2>
      {session.status === 'signedIn' && (
        <dl>
          <dt className="text-sm font-semibold">{t('profile.account.email')}</dt>
          <dd className="break-all">{session.user.email}</dd>
        </dl>
      )}
      <div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void logout()}>
            {t('profile.account.logout')}
          </Button>
          <Button variant="danger" onClick={() => setConfirming(true)}>
            {t('profile.account.logoutAll')}
          </Button>
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-sm font-semibold text-rose-deep">
            {t('profile.account.logoutAllError')}
          </p>
        )}
      </div>
      <ChangePasswordForm />
      <ConfirmDialog
        open={confirming}
        title={t('profile.account.logoutAllTitle')}
        description={t('profile.account.logoutAllConfirm')}
        confirmLabel={t('profile.account.logoutAllAction')}
        cancelLabel={t('profile.account.logoutAllCancel')}
        onConfirm={signOutEverywhere}
        onCancel={() => setConfirming(false)}
        destructive
        busy={busy}
      />
    </section>
  );
}
