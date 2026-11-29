import {
  DISPLAY_NAME_MAX,
  cleanTitle,
  isValidEmail,
  normalizeEmail,
  passwordProblems,
} from '@game-journal/contracts';
import { isServiceError } from '@/services';
import type { TranslationKey } from './i18n';

/** What is wrong with one field; the form shows `auth.error.<problem>`. */
export type FieldProblem =
  'required' | 'invalidEmail' | 'password' | 'passwordsDontMatch' | 'displayNameTooLong';

export type FieldProblems<Field extends string> = Partial<Record<Field, FieldProblem>>;

export type LoginField = 'email' | 'password';
export type RegisterField = 'displayName' | 'email' | 'password';
export type PasswordChangeField = 'currentPassword' | 'newPassword' | 'confirmPassword';

function emailProblem(email: string): FieldProblem | undefined {
  if (email.trim() === '') return 'required';
  return isValidEmail(normalizeEmail(email)) ? undefined : 'invalidEmail';
}

function newPasswordProblem(password: string): FieldProblem | undefined {
  if (password === '') return 'required';
  return passwordProblems(password).length > 0 ? 'password' : undefined;
}

/** Only the problems there are, in the order of the form. */
function only<Field extends string>(
  entries: [Field, FieldProblem | undefined][],
): FieldProblems<Field> {
  return Object.fromEntries(
    entries.filter(([, problem]) => problem !== undefined),
  ) as FieldProblems<Field>;
}

/** Signing in only checks that something was written: the rules are for new passwords. */
export function validateLogin(values: Record<LoginField, string>): FieldProblems<LoginField> {
  return only<LoginField>([
    ['email', emailProblem(values.email)],
    ['password', values.password === '' ? 'required' : undefined],
  ]);
}

export function validateRegister(
  values: Record<RegisterField, string>,
): FieldProblems<RegisterField> {
  const name = cleanTitle(values.displayName);
  return only<RegisterField>([
    [
      'displayName',
      name === '' ? 'required' : name.length > DISPLAY_NAME_MAX ? 'displayNameTooLong' : undefined,
    ],
    ['email', emailProblem(values.email)],
    ['password', newPasswordProblem(values.password)],
  ]);
}

export function validatePasswordChange(
  values: Record<PasswordChangeField, string>,
): FieldProblems<PasswordChangeField> {
  return only<PasswordChangeField>([
    ['currentPassword', values.currentPassword === '' ? 'required' : undefined],
    ['newPassword', newPasswordProblem(values.newPassword)],
    [
      'confirmPassword',
      values.confirmPassword === ''
        ? 'required'
        : values.confirmPassword !== values.newPassword
          ? 'passwordsDontMatch'
          : undefined,
    ],
  ]);
}

const DETAIL_PROBLEMS: Record<string, FieldProblem> = {
  email: 'invalidEmail',
  password: 'password',
  newPassword: 'password',
  displayName: 'required',
};

/**
 * The problems an `invalid` answer of the API names, on the fields of this form. The form checks
 * the same rules first, so this only happens if they ever differ.
 */
export function problemsFromError<Field extends string>(
  error: unknown,
  fields: readonly Field[],
): FieldProblems<Field> {
  if (!isServiceError(error, 'invalid') || !error.details) return {};
  const problems: FieldProblems<Field> = {};
  for (const { field } of error.details) {
    if ((fields as readonly string[]).includes(field)) {
      problems[field as Field] = DETAIL_PROBLEMS[field] ?? 'required';
    }
  }
  return problems;
}

/** The message of the whole form for an error that is not about one field. */
export function formErrorKey(error: unknown): TranslationKey {
  if (isServiceError(error, 'invalid_credentials')) return 'auth.error.invalidCredentials';
  if (isServiceError(error, 'email_taken')) return 'auth.error.emailTaken';
  if (isServiceError(error, 'rate_limited')) return 'auth.error.rateLimited';
  if (isServiceError(error, 'network')) return 'common.networkError';
  if (isServiceError(error, 'internal')) return 'common.serverError';
  return 'auth.error.generic';
}

/** The field to focus: the first of the form that has a problem. */
export function firstProblem<Field extends string>(
  order: readonly Field[],
  problems: FieldProblems<Field>,
): Field | undefined {
  return order.find((field) => problems[field] !== undefined);
}
