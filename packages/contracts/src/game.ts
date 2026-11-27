import type { z } from 'zod';
import type { gameSchema, gameTitleInputSchema } from './schemas/game';

export type Game = z.infer<typeof gameSchema>;

/** What the player sends to create a game. */
export type GameTitleInput = z.input<typeof gameTitleInputSchema>;
