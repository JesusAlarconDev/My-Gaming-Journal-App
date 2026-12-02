import { ChevronDown } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useSession } from '@/hooks/useSession';
import { cx } from '@/lib/cx';
import { useT } from '@/lib/i18n';
import { ChangePasswordForm } from './ChangePasswordForm';

/**
 * The account in the profile (RF-30), in two cards: the account (email, signing out everywhere)
 * and the password, whose form opens on demand. Signing out of this browser is in the header's
 * account menu.
 */
export function AccountSection() {
  return (
    <>
      <AccountCard />
      <PasswordCard />
    </>
  );
}

function AccountCard() {
  const t = useT();
  const { session, logoutAll } = useSession();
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
    <section aria-labelledby="profile-account-title">
      <Card className="space-y-5">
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
          <Button variant="danger" onClick={() => setConfirming(true)}>
            {t('profile.account.logoutAll')}
          </Button>
          {failed && (
            <p role="alert" className="mt-3 text-sm font-semibold text-rose-deep">
              {t('profile.account.logoutAllError')}
            </p>
          )}
        </div>
      </Card>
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

function PasswordCard() {
  const t = useT();
  const formId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState(false);

  const close = (wasChanged: boolean) => {
    setOpen(false);
    setChanged(wasChanged);
    toggle.current?.focus();
  };

  return (
    <section aria-labelledby="profile-password-title">
      <Card>
        <h2 id="profile-password-title" className="mb-4 font-display text-2xl">
          {t('profile.account.passwordTitle')}
        </h2>
        <Button
          ref={toggle}
          variant="secondary"
          aria-expanded={open}
          aria-controls={open ? formId : undefined}
          onClick={() => {
            setChanged(false);
            setOpen((current) => !current);
          }}
        >
          {t('profile.account.changePassword')}
          <ChevronDown
            aria-hidden="true"
            size={18}
            className={cx('motion-safe:transition-transform', open && 'rotate-180')}
          />
        </Button>
        {open && (
          <ChangePasswordForm
            id={formId}
            onChanged={() => close(true)}
            onCancel={() => close(false)}
          />
        )}
        {/* Always there, so the change is announced. */}
        <p aria-live="polite" className="mt-3 text-sm text-cocoa-soft empty:mt-0">
          {changed ? t('profile.account.passwordChanged') : ''}
        </p>
      </Card>
    </section>
  );
}
