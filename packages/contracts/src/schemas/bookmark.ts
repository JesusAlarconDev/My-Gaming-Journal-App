import { z } from 'zod';
import { BOOKMARK_COLORS, BOOKMARK_STYLES } from '../bookmark';

/** What the player chooses for a bookmark. */
export const bookmarkLookSchema = z.object({
  style: z.enum(BOOKMARK_STYLES),
  color: z.enum(BOOKMARK_COLORS),
});

/** What the player sends to put a bookmark on an entry. */
export const bookmarkInputSchema = z.object({
  entryId: z.string().min(1),
  ...bookmarkLookSchema.shape,
});

export const bookmarkSchema = z.object({
  entryId: z.string(),
  userId: z.string(),
  ...bookmarkLookSchema.shape,
  createdAt: z.iso.datetime(),
});
