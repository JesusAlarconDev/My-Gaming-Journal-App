import { describe, expect, expectTypeOf, it } from 'vitest';
import type { Locale } from '../locale';
import type { User, UserPreferences } from '../user';
import { userPreferencesSchema, userSchema } from './user';

describe('userPreferencesSchema', () => {
  it('accepts a known language or none', () => {
    expect(userPreferencesSchema.parse({ locale: 'en' })).toEqual({ locale: 'en' });
    expect(userPreferencesSchema.parse({})).toEqual({});
  });

  it('rejects an unknown language', () => {
    expect(userPreferencesSchema.safeParse({ locale: 'fr' }).success).toBe(false);
  });

  it('drops unknown fields', () => {
    expect(userPreferencesSchema.parse({ locale: 'es', theme: 'dark' })).toEqual({ locale: 'es' });
  });
});

describe('userSchema', () => {
  it('accepts a user', () => {
    const user = {
      id: 'u1',
      email: 'alex@example.com',
      displayName: 'Alex',
      preferences: {},
      createdAt: '2024-03-12T10:00:00.000Z',
    };
    expect(userSchema.parse(user)).toEqual(user);
  });
});

describe('inferred types keep their shape', () => {
  it('UserPreferences and User', () => {
    expectTypeOf<UserPreferences>().toEqualTypeOf<{ locale?: Locale }>();
    expectTypeOf<User>().toEqualTypeOf<{
      id: string;
      email: string;
      displayName: string;
      avatarUrl?: string;
      preferences: UserPreferences;
      createdAt: string;
    }>();
  });
});
