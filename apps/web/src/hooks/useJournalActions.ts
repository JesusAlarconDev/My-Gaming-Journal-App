import type { Game, JournalEntry, JournalEntryInput } from '@game-journal/contracts';
import { services } from '@/services';

export interface JournalActions {
  createEntry(input: JournalEntryInput): Promise<JournalEntry>;
  updateEntry(id: string, input: Omit<JournalEntryInput, 'gameId'>): Promise<JournalEntry>;
  createGame(title: string): Promise<Game>;
}

// Defined once, so the object is stable between renders. It looks the service up on every call.
const actions: JournalActions = {
  createEntry: (input) => services.journal.createEntry(input),
  updateEntry: (id, input) => services.journal.updateEntry(id, input),
  createGame: (title) => services.games.createGame(title),
};

/** The writes of the journal, through the service layer, so components never import `services`. */
export function useJournalActions(): JournalActions {
  return actions;
}
