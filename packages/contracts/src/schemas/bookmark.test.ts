import { describe, expect, expectTypeOf, it } from 'vitest';
import type { Bookmark, BookmarkColor, BookmarkLook, BookmarkStyle } from '../bookmark';
import { bookmarkInputSchema, bookmarkLookSchema, bookmarkSchema } from './bookmark';

describe('bookmarkLookSchema', () => {
  it('accepts a known style and colour', () => {
    expect(bookmarkLookSchema.parse({ style: 'washi', color: 'gold' })).toEqual({
      style: 'washi',
      color: 'gold',
    });
  });

  it('rejects an unknown style or colour', () => {
    expect(bookmarkLookSchema.safeParse({ style: 'sticker', color: 'gold' }).success).toBe(false);
    expect(bookmarkLookSchema.safeParse({ style: 'tab', color: 'purple' }).success).toBe(false);
  });
});

describe('bookmarkInputSchema', () => {
  it('needs the entry', () => {
    expect(bookmarkInputSchema.safeParse({ style: 'tab', color: 'sage' }).success).toBe(false);
    expect(
      bookmarkInputSchema.safeParse({ entryId: 'e1', style: 'tab', color: 'sage' }).success,
    ).toBe(true);
  });
});

describe('bookmarkSchema', () => {
  it('accepts a bookmark', () => {
    const bookmark = {
      entryId: 'e1',
      userId: 'u1',
      style: 'ribbon',
      color: 'rose',
      createdAt: '2026-11-01T10:00:00.000Z',
    };
    expect(bookmarkSchema.parse(bookmark)).toEqual(bookmark);
  });
});

describe('inferred types keep their shape', () => {
  it('BookmarkLook and Bookmark', () => {
    expectTypeOf<BookmarkLook>().toEqualTypeOf<{ style: BookmarkStyle; color: BookmarkColor }>();
    expectTypeOf<Bookmark>().toEqualTypeOf<{
      entryId: string;
      userId: string;
      style: BookmarkStyle;
      color: BookmarkColor;
      createdAt: string;
    }>();
  });
});
