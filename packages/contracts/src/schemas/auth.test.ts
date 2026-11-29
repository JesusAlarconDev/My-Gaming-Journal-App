import { describe, expect, expectTypeOf, it } from 'vitest';
import type { AuthResponse, ChangePasswordInput, LoginInput, RegisterInput } from '../auth';
import type { User } from '../user';
import {
  authResponseSchema,
  changePasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
} from './auth';

const password = 'Cozy-journal';

function issues(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return (result.error?.issues ?? []).map((issue) => ({
    field: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

describe('registerInputSchema', () => {
  it('normalises the email and cleans the name', () => {
    expect(
      registerInputSchema.parse({
        email: ' Alex@Example.com ',
        password,
        displayName: '  Alex  P ',
      }),
    ).toEqual({ email: 'alex@example.com', password, displayName: 'Alex P' });
  });

  it('drops unknown fields', () => {
    expect(
      registerInputSchema.parse({ email: 'a@b.co', password, displayName: 'Alex', role: 'admin' }),
    ).toEqual({ email: 'a@b.co', password, displayName: 'Alex' });
  });

  it('gives one issue per broken password rule, named by the rule', () => {
    const result = registerInputSchema.safeParse({
      email: 'a@b.co',
      password: 'short',
      displayName: 'Alex',
    });
    expect(issues(result)).toEqual([
      { field: 'password', message: 'min_length' },
      { field: 'password', message: 'uppercase' },
      { field: 'password', message: 'symbol' },
    ]);
  });

  it('rejects a bad email and an empty or too long name', () => {
    expect(
      issues(registerInputSchema.safeParse({ email: 'alex', password, displayName: '   ' })).map(
        (issue) => issue.field,
      ),
    ).toEqual(['email', 'displayName']);
    expect(
      registerInputSchema.safeParse({ email: 'a@b.co', password, displayName: 'x'.repeat(41) })
        .success,
    ).toBe(false);
  });

  it('normalises the password', () => {
    const decomposed = 'Café-journal'.normalize('NFD');
    expect(
      registerInputSchema.parse({ email: 'a@b.co', password: decomposed, displayName: 'Alex' })
        .password,
    ).toBe('Café-journal'.normalize('NFC'));
  });
});

describe('loginInputSchema', () => {
  it('does not apply the password rules', () => {
    expect(loginInputSchema.parse({ email: 'A@B.co', password: 'old' })).toEqual({
      email: 'a@b.co',
      password: 'old',
    });
  });

  it('rejects an empty or huge password', () => {
    expect(loginInputSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
    expect(
      loginInputSchema.safeParse({ email: 'a@b.co', password: 'x'.repeat(1025) }).success,
    ).toBe(false);
  });
});

describe('changePasswordInputSchema', () => {
  it('checks only the new password against the rules', () => {
    expect(
      changePasswordInputSchema.parse({ currentPassword: 'old', newPassword: password }),
    ).toEqual({ currentPassword: 'old', newPassword: password });
    expect(
      issues(
        changePasswordInputSchema.safeParse({
          currentPassword: 'old',
          newPassword: 'cozy-journal',
        }),
      ),
    ).toEqual([{ field: 'newPassword', message: 'uppercase' }]);
  });
});

describe('authResponseSchema', () => {
  it('accepts a token and a user', () => {
    const response = {
      accessToken: 'token',
      user: {
        id: 'u1',
        email: 'a@b.co',
        displayName: 'Alex',
        preferences: {},
        createdAt: '2024-03-12T10:00:00.000Z',
      },
    };
    expect(authResponseSchema.parse(response)).toEqual(response);
  });
});

describe('inferred types keep their shape', () => {
  it('inputs and response', () => {
    expectTypeOf<RegisterInput>().toEqualTypeOf<{
      email: string;
      password: string;
      displayName: string;
    }>();
    expectTypeOf<LoginInput>().toEqualTypeOf<{ email: string; password: string }>();
    expectTypeOf<ChangePasswordInput>().toEqualTypeOf<{
      currentPassword: string;
      newPassword: string;
    }>();
    expectTypeOf<AuthResponse>().toEqualTypeOf<{ accessToken: string; user: User }>();
  });
});
