import { z } from 'zod';
import { TITLE_MAX, cleanTitle } from '../text';

export const gameSchema = z.object({
  id: z.string(),
  title: z.string(),
  coverUrl: z.string().optional(),
  platforms: z.array(z.string()),
  genres: z.array(z.string()),
  releaseYear: z.int().optional(),
  developer: z.string().optional(),
  description: z.string().optional(),
});

/** The title of a game the player creates, cleaned of stray whitespace before it is checked. */
export const gameTitleInputSchema = z.object({
  title: z
    .string()
    .transform(cleanTitle)
    .pipe(
      z
        .string()
        .min(1, 'The title is empty')
        .max(TITLE_MAX, `The title is longer than ${TITLE_MAX} characters`),
    ),
});
