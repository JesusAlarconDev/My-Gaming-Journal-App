import { useId } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PasswordRequirements } from '@/components/PasswordRequirements';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuthForm } from '@/hooks/useAuthForm';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useSession } from '@/hooks/useSession';
import { validateRegister, type RegisterField } from '@/lib/authForms';
import { useT } from '@/lib/i18n';
import { AuthLayout } from './AuthLayout';

const FIELDS: readonly RegisterField[] = ['displayName', 'email', 'password'];
const EMPTY: Record<RegisterField, string> = { displayName: '', email: '', password: '' };

export function RegisterPage() {
  const t = useT();
  const { register } = useSession();
  const location = useLocation();
  const requirementsId = useId();
  useDocumentTitle(t('auth.register.title'));

  // Once the account exists the player is signed in and the page leaves by itself (`PublicOnly`).
  const form = useAuthForm({
    fields: FIELDS,
    initial: EMPTY,
    validate: validateRegister,
    send: register,
    focusOnError: 'email',
  });

  return (
    <AuthLayout title={t('auth.register.title')} description={t('auth.register.description')}>
      <form noValidate onSubmit={form.submit} className="space-y-5">
        <TextField
          {...form.field('displayName')}
          label={t('auth.field.displayName')}
          hint={t('auth.field.displayNameHint')}
          autoComplete="name"
        />
        <TextField
          {...form.field('email')}
          label={t('auth.field.email')}
          type="email"
          autoComplete="email"
        />
        <div>
          <TextField
            {...form.field('password')}
            label={t('auth.field.password')}
            type="password"
            autoComplete="new-password"
            describedBy={requirementsId}
          />
          <PasswordRequirements id={requirementsId} password={form.values.password} />
        </div>
        {form.formError && (
          <p role="alert" className="text-sm font-semibold text-rose-deep">
            {form.formError}
          </p>
        )}
        <Button type="submit" disabled={form.busy} className="w-full">
          {form.busy ? t('auth.register.submitting') : t('auth.register.submit')}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm">
        {t('auth.register.toLogin')}{' '}
        <Link
          to={{ pathname: '/login', search: location.search }}
          className="font-semibold underline"
        >
          {t('auth.register.toLoginLink')}
        </Link>
      </p>
    </AuthLayout>
  );
}
