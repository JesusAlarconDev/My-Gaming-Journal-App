import type { Locale } from './locale';

export interface UserPreferences {
  /** The language the player chose; absent while they have not chosen one (the app follows the browser). */
  locale?: Locale;
}

export interface User {
  id: string;
  displayName: string;
  avatarUrl?: string;
  /** Always present, possibly empty. */
  preferences: UserPreferences;
  createdAt: string;
}
