import { useId } from 'react';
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

interface ChangePasswordFormProps {
  id: string;
  /** The password changed: the other sessions are closed and this one stays open (RF-4). */
  onChanged: () => void;
  onCancel: () => void;
}

/** The fields to change the password, shown when the player asks for them (RF-30). */
export function ChangePasswordForm({ id, onChanged, onCancel }: ChangePasswordFormProps) {
  const t = useT();
  const { changePassword } = useSession();
  const requirementsId = useId();

  const form = useAuthForm({
    fields: FIELDS,
    initial: EMPTY,
    validate: validatePasswordChange,
    send: ({ currentPassword, newPassword }) => changePassword({ currentPassword, newPassword }),
    focusOnError: 'currentPassword',
    onSuccess: onChanged,
  });

  const cancel = () => {
    form.reset();
    onCancel();
  };

  return (
    <form id={id} noValidate onSubmit={form.submit} className="mt-4 max-w-md space-y-4">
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
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={form.busy}>
          {form.busy
            ? t('profile.account.changingPassword')
            : t('profile.account.changePasswordSubmit')}
        </Button>
        <Button variant="ghost" onClick={cancel} disabled={form.busy}>
          {t('profile.account.cancel')}
        </Button>
      </div>
    </form>
  );
}
