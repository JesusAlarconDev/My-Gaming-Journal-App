import type { z } from 'zod';
import type {
  authResponseSchema,
  changePasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
} from './schemas/auth';

/*
 * The account rules, as plain functions so the web can use them without bundling Zod. The schemas
 * in `schemas/auth.ts` are built on these same functions.
 */

/** The longest email an account can have (RFC 5321). */
export const EMAIL_MAX = 254;

/** The longest a player's name can be. */
export const DISPLAY_NAME_MAX = 40;

/** How an email is stored and compared: trimmed and lower-cased. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Whether it looks like an email: something, `@`, a domain with a dot, no spaces. The only real
 * check of an email is sending it a message, which the app does not do.
 */
export function isValidEmail(value: string): boolean {
  return value.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Password length, counted in characters (code points), not in UTF-16 units. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

/** Each requirement a new password must meet. */
export const PASSWORD_RULES = [
  'min_length',
  'max_length',
  'uppercase',
  'lowercase',
  'symbol',
] as const;
export type PasswordRule = (typeof PASSWORD_RULES)[number];

/**
 * The same password typed on two keyboards (a composed `é` or `e` plus a combining accent) must be
 * the same password, so it is normalised before checking it and before hashing it.
 */
export function normalizePassword(value: string): string {
  return value.normalize('NFC');
}

/**
 * The requirements a new password breaks, empty when it is valid. Upper and lower case are any
 * Unicode letter of that case (`É`, `ñ`); a symbol is anything that is not a letter, a digit or
 * whitespace (`!`, `€`, `_`, an emoji).
 */
export function passwordProblems(password: string): PasswordRule[] {
  const value = normalizePassword(password);
  const length = [...value].length;
  const problems: PasswordRule[] = [];
  if (length < PASSWORD_MIN) problems.push('min_length');
  if (length > PASSWORD_MAX) problems.push('max_length');
  if (!/\p{Lu}/u.test(value)) problems.push('uppercase');
  if (!/\p{Ll}/u.test(value)) problems.push('lowercase');
  if (!/[^\p{L}\p{N}\s]/u.test(value)) problems.push('symbol');
  return problems;
}

export type RegisterInput = z.input<typeof registerInputSchema>;
export type LoginInput = z.input<typeof loginInputSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordInputSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
