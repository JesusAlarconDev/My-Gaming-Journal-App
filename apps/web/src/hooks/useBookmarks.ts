import { useCallback, useState } from 'react';
import type { Bookmark, BookmarkLook } from '@game-journal/contracts';
import { DEFAULT_BOOKMARK_STYLE, nextFreeColor } from '@/lib/bookmarks';
import { services } from '@/services';
import { useAsync } from './useAsync';

const loadBookmarks = () => services.bookmarks.listBookmarks();

type Change = (list: Bookmark[]) => Bookmark[];

/** Puts `bookmark` back as it was before a write that failed: as it was, or gone if it was new. */
function putBack(entryId: string, previous: Bookmark | undefined): Change {
  return (list) => {
    const others = list.filter((bookmark) => bookmark.entryId !== entryId);
    return previous ? [...others, previous] : others;
  };
}

function replace(saved: Bookmark): Change {
  return (list) => list.map((bookmark) => (bookmark.entryId === saved.entryId ? saved : bookmark));
}

/**
 * The player's bookmarks, through the service layer. Writes are optimistic: the change shows at
 * once and, if the service refuses it, that bookmark goes back to how it was and the promise
 * rejects, so the caller can say so. Until they load, or if loading fails, there are none.
 */
export function useBookmarks() {
  const loaded = useAsync(loadBookmarks);
  const data = loaded.status === 'success' ? loaded.data : undefined;
  const [synced, setSynced] = useState(data);
  const [list, setList] = useState<Bookmark[]>(data ?? []);
  // Fresh data from the service (first load or reload) replaces the local copy. Adjusting state
  // while rendering, as React allows for the component's own state.
  if (data !== synced) {
    setSynced(data);
    setList(data ?? []);
  }

  const write = useCallback(
    async (
      entryId: string,
      previous: Bookmark | undefined,
      change: Change,
      save: () => Promise<Bookmark | void>,
    ) => {
      setList(change);
      try {
        const saved = await save();
        if (saved) setList(replace(saved));
      } catch (error) {
        setList(putBack(entryId, previous));
        throw error;
      }
    },
    [],
  );

  const add = (entryId: string) => {
    const look: BookmarkLook = { style: DEFAULT_BOOKMARK_STYLE, color: nextFreeColor(list) };
    const draft: Bookmark = { entryId, userId: '', createdAt: new Date().toISOString(), ...look };
    return write(
      entryId,
      undefined,
      (current) => [...current.filter((bookmark) => bookmark.entryId !== entryId), draft],
      () => services.bookmarks.addBookmark(entryId, look),
    );
  };

  const update = (entryId: string, look: BookmarkLook) => {
    const previous = list.find((bookmark) => bookmark.entryId === entryId);
    return write(
      entryId,
      previous,
      (current) =>
        current.map((bookmark) =>
          bookmark.entryId === entryId ? { ...bookmark, ...look } : bookmark,
        ),
      () => services.bookmarks.updateBookmark(entryId, look),
    );
  };

  const remove = (entryId: string) => {
    const previous = list.find((bookmark) => bookmark.entryId === entryId);
    return write(
      entryId,
      previous,
      (current) => current.filter((bookmark) => bookmark.entryId !== entryId),
      () => services.bookmarks.removeBookmark(entryId),
    );
  };

  return { status: loaded.status, bookmarks: list, add, update, remove, reload: loaded.reload };
}

export type BookmarksApi = ReturnType<typeof useBookmarks>;
