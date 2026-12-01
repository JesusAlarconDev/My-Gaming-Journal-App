import { useId, useState } from 'react';
import { PasswordRequirements } from '@/components/PasswordRequirements';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuthForm } from '@/hooks/useAuthForm';
import { useSession } from '@/hooks/useSession';
import { validatePasswordChange, type PasswordChangeField } from '@/lib/authForms';
import { useT } from '@/lib/i18n';

const FIELDS: readonly PasswordChangeField[] = [
  'currentPassword',
  'newPassword',
  'confirmPassword',
];
const EMPTY: Record<PasswordChangeField, string> = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

/** Changes the password; the other sessions are closed and this one stays open (RF-4). */
export function ChangePasswordForm() {
  const t = useT();
  const { changePassword } = useSession();
  const requirementsId = useId();
  const [changed, setChanged] = useState(false);

  const form = useAuthForm({
    fields: FIELDS,
    initial: EMPTY,
    validate: validatePasswordChange,
    send: ({ currentPassword, newPassword }) => {
      setChanged(false);
      return changePassword({ currentPassword, newPassword });
    },
    focusOnError: 'currentPassword',
    onSuccess: () => setChanged(true),
  });

  return (
    <form noValidate onSubmit={form.submit} className="max-w-md space-y-5">
      <h3 className="font-display text-xl">{t('profile.account.changePassword')}</h3>
      <TextField
        {...form.field('currentPassword')}
        label={t('profile.account.currentPassword')}
        type="password"
        autoComplete="current-password"
      />
      <div>
        <TextField
          {...form.field('newPassword')}
          label={t('profile.account.newPassword')}
          type="password"
          autoComplete="new-password"
          describedBy={requirementsId}
        />
        <PasswordRequirements id={requirementsId} password={form.values.newPassword} />
      </div>
      <TextField
        {...form.field('confirmPassword')}
        label={t('profile.account.confirmPassword')}
        type="password"
        autoComplete="new-password"
      />
      {form.formError && (
        <p role="alert" className="text-sm font-semibold text-rose-deep">
          {form.formError}
        </p>
      )}
      {/* Always there, so the change is announced. */}
      <p aria-live="polite" className="text-sm text-cocoa-soft">
        {changed ? t('profile.account.passwordChanged') : ''}
      </p>
      <Button type="submit" variant="secondary" disabled={form.busy}>
        {form.busy
          ? t('profile.account.changingPassword')
          : t('profile.account.changePasswordSubmit')}
      </Button>
    </form>
  );
}
