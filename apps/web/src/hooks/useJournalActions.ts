import type { Game, JournalEntry, JournalEntryInput } from '@game-journal/contracts';
import { services } from '@/services';

export interface JournalActions {
  createEntry(input: JournalEntryInput): Promise<JournalEntry>;
  updateEntry(id: string, input: Omit<JournalEntryInput, 'gameId'>): Promise<JournalEntry>;
  createGame(title: string): Promise<Game>;
  deleteEntry(id: string): Promise<void>;
  restoreEntry(id: string): Promise<JournalEntry>;
  deleteGame(id: string): Promise<void>;
  restoreGame(id: string): Promise<Game>;
}

// Defined once, so the object is stable between renders. It looks the service up on every call.
const actions: JournalActions = {
  createEntry: (input) => services.journal.createEntry(input),
  updateEntry: (id, input) => services.journal.updateEntry(id, input),
  createGame: (title) => services.games.createGame(title),
  deleteEntry: (id) => services.journal.deleteEntry(id),
  restoreEntry: (id) => services.journal.restoreEntry(id),
  deleteGame: (id) => services.games.deleteGame(id),
  restoreGame: (id) => services.games.restoreGame(id),
};

/** The writes of the journal and the collection (create, edit, remove, restore), through the service layer, so components never import `services`. */
export function useJournalActions(): JournalActions {
  return actions;
}
