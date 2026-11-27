import { describe, expect, expectTypeOf, it } from 'vitest';
import type { Game } from '../game';
import { TITLE_MAX } from '../text';
import { gameSchema, gameTitleInputSchema } from './game';

describe('gameTitleInputSchema', () => {
  it('cleans stray whitespace', () => {
    expect(gameTitleInputSchema.parse({ title: '  Hollow   Knight ' })).toEqual({
      title: 'Hollow Knight',
    });
  });

  it('rejects an empty or blank title', () => {
    expect(gameTitleInputSchema.safeParse({ title: '' }).success).toBe(false);
    expect(gameTitleInputSchema.safeParse({ title: '   ' }).success).toBe(false);
  });

  it(`accepts ${TITLE_MAX} characters and rejects one more`, () => {
    expect(gameTitleInputSchema.safeParse({ title: 'a'.repeat(TITLE_MAX) }).success).toBe(true);
    expect(gameTitleInputSchema.safeParse({ title: 'a'.repeat(TITLE_MAX + 1) }).success).toBe(
      false,
    );
  });

  it('rejects a title that is not text', () => {
    expect(gameTitleInputSchema.safeParse({ title: { $gt: '' } }).success).toBe(false);
    expect(gameTitleInputSchema.safeParse({}).success).toBe(false);
  });
});

describe('gameSchema', () => {
  it('accepts a game with only the required fields', () => {
    const game = { id: 'g1', title: 'Hades', platforms: [], genres: [] };
    expect(gameSchema.parse(game)).toEqual(game);
  });
});

describe('inferred types keep their shape', () => {
  it('Game', () => {
    expectTypeOf<Game>().toEqualTypeOf<{
      id: string;
      title: string;
      coverUrl?: string;
      platforms: string[];
      genres: string[];
      releaseYear?: number;
      developer?: string;
      description?: string;
    }>();
  });
});
