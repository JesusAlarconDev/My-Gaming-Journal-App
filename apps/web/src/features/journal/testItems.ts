import type { EntryCapture, Game, JournalEntry } from '@game-journal/contracts';
import type { JournalItem } from '@/lib/library';
import type { CaptureEditing } from './EditCaptures';

/** Captures whose thumbnail is the given address; the large version adds `?full`. */
export function makeCaptures(...urls: string[]): EntryCapture[] {
  return urls.map((url) => ({ id: url, url: `${url}?full`, thumbUrl: url }));
}

/** Writing captures with nothing going on; a test replaces what it looks at. */
export function captureEditing(changes: Partial<CaptureEditing> = {}): CaptureEditing {
  return {
    pending: [],
    added: 0,
    removing: false,
    savedIds: [],
    onAdd: () => {},
    onRemove: async () => true,
    ...changes,
  };
}

/** Builders for journal book tests. They never touch the mock data of the services. */
export function makeItem(entry: Partial<JournalEntry> = {}, game: Partial<Game> = {}): JournalItem {
  return {
    game: { id: 'g1', title: 'Hades', source: 'custom', platforms: [], genres: [], ...game },
    entry: {
      id: 'e1',
      userId: 'u1',
      gameId: 'g1',
      status: 'completed',
      loggedAt: '2026-01-01T00:00:00.000Z',
      captures: [],
      ...entry,
    },
  };
}

export const COMPLETE_ENTRY: Partial<JournalEntry> = {
  rating: 4,
  review: 'Morir nunca se sintió tan bien.',
  likedText: 'La narrativa y el combate.',
  dislikedText: 'Algunas salas se repiten.',
  categoryRatings: { gameplay: 5, story: 5, music: 4, graphics: 5 },
  suggestedGames: ['Juego de ejemplo A', 'Juego de ejemplo B', 'Juego de ejemplo C'],
};
