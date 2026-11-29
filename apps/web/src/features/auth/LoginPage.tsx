import { Link, useLocation } from 'react-router-dom';
import type { LoginPageState } from '@/app/RequireSession';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuthForm } from '@/hooks/useAuthForm';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useSession } from '@/hooks/useSession';
import { validateLogin, type LoginField } from '@/lib/authForms';
import { useT } from '@/lib/i18n';
import { AuthLayout } from './AuthLayout';

const FIELDS: readonly LoginField[] = ['email', 'password'];
const EMPTY: Record<LoginField, string> = { email: '', password: '' };

export function LoginPage() {
  const t = useT();
  const { login } = useSession();
  const location = useLocation();
  useDocumentTitle(t('auth.login.title'));
  const expired = (location.state as LoginPageState | null)?.sessionExpired === true;

  // Once signed in the page leaves by itself, to where the player was heading (`PublicOnly`).
  const form = useAuthForm({
    fields: FIELDS,
    initial: EMPTY,
    validate: validateLogin,
    send: login,
    focusOnError: 'password',
  });

  return (
    <AuthLayout title={t('auth.login.title')} description={t('auth.login.description')}>
      {expired && (
        <p role="status" className="mb-6 rounded-card bg-cream px-4 py-3 text-sm font-semibold">
          {t('auth.sessionExpired')}
        </p>
      )}
      <form noValidate onSubmit={form.submit} className="space-y-5">
        <TextField
          {...form.field('email')}
          label={t('auth.field.email')}
          type="email"
          autoComplete="email"
        />
        <TextField
          {...form.field('password')}
          label={t('auth.field.password')}
          type="password"
          autoComplete="current-password"
        />
        {form.formError && (
          <p role="alert" className="text-sm font-semibold text-rose-deep">
            {form.formError}
          </p>
        )}
        <Button type="submit" disabled={form.busy} className="w-full">
          {form.busy ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm">
        {t('auth.login.toRegister')}{' '}
        <Link
          to={{ pathname: '/register', search: location.search }}
          className="font-semibold underline"
        >
          {t('auth.login.toRegisterLink')}
        </Link>
      </p>
    </AuthLayout>
  );
}
