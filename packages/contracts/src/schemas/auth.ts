import { z } from 'zod';
import {
  DISPLAY_NAME_MAX,
  isValidEmail,
  normalizeEmail,
  normalizePassword,
  passwordProblems,
} from '../auth';
import { cleanTitle } from '../text';
import { userSchema } from './user';

/** The longest password the API reads when signing in, so a huge body is never hashed. */
const LOGIN_PASSWORD_MAX = 1024;

const emailSchema = z
  .string()
  .transform(normalizeEmail)
  .refine(isValidEmail, 'The email is not valid');

/** A password being created: every broken requirement is one issue whose message is the rule. */
const newPasswordSchema = z
  .string()
  .transform(normalizePassword)
  .superRefine((value, context) => {
    for (const rule of passwordProblems(value)) context.addIssue({ code: 'custom', message: rule });
  });

/**
 * A password being checked. The requirements only apply when it is created, so a change of rules
 * never locks anyone out.
 */
const currentPasswordSchema = z
  .string()
  .min(1, 'The password is empty')
  .max(LOGIN_PASSWORD_MAX, 'The password is too long')
  .transform(normalizePassword);

export const registerInputSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  displayName: z
    .string()
    .transform(cleanTitle)
    .pipe(
      z
        .string()
        .min(1, 'The name is empty')
        .max(DISPLAY_NAME_MAX, `The name is longer than ${DISPLAY_NAME_MAX} characters`),
    ),
});

export const loginInputSchema = z.object({
  email: emailSchema,
  password: currentPasswordSchema,
});

export const changePasswordInputSchema = z.object({
  currentPassword: currentPasswordSchema,
  newPassword: newPasswordSchema,
});

/** What signing up, signing in, renewing the session and changing the password answer. */
export const authResponseSchema = z.object({
  accessToken: z.string(),
  user: userSchema,
});
