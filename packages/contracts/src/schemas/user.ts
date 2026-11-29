import { z } from 'zod';
import { LOCALES } from '../locale';

export const userPreferencesSchema = z.object({
  /** The language the player chose; absent while they have not chosen one (the app follows the browser). */
  locale: z.enum(LOCALES).optional(),
});

export const userSchema = z.object({
  id: z.string(),
  /** Only the player themselves ever receives it. */
  email: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().optional(),
  /** Always present, possibly empty. */
  preferences: userPreferencesSchema,
  createdAt: z.iso.datetime(),
});
