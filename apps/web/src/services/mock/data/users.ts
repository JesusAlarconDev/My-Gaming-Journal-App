import type { User } from '@game-journal/contracts';

export const MOCK_USER: User = {
  id: 'user-1',
  email: 'alex@example.com',
  displayName: 'Alex',
  preferences: {},
  createdAt: '2024-03-12T10:00:00.000Z',
};

/** The password of the sample player in the mock (tests only). */
export const MOCK_PASSWORD = 'Cozy-journal-2026';
