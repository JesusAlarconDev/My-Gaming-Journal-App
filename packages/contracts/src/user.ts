import type { z } from 'zod';
import type { userPreferencesSchema, userSchema } from './schemas/user';

export type UserPreferences = z.infer<typeof userPreferencesSchema>;

export type User = z.infer<typeof userSchema>;
