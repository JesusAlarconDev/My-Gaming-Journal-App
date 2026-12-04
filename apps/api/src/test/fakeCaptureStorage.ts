import { StorageUnavailableError, type CaptureStorage } from '../services/captures/storage';

export interface FakeCaptureStorage extends CaptureStorage {
  /** What is kept now, by id. */
  files: Map<string, Buffer>;
  /** The ids asked to be removed. */
  removed: string[];
  /** While true, keeping and removing fail, as an unreachable storage would. */
  down: boolean;
  /** Empties it and brings it back up. */
  reset(): void;
}

/** The storage of the tests: in memory, never the network. */
export function createFakeCaptureStorage(): FakeCaptureStorage {
  let count = 0;
  const requireUp = () => {
    if (storage.down) throw new StorageUnavailableError('The fake storage is down');
  };
  const storage: FakeCaptureStorage = {
    files: new Map(),
    removed: [],
    down: false,
    async put(bytes) {
      requireUp();
      count += 1;
      const publicId = `test/file-${count}`;
      storage.files.set(publicId, Buffer.from(bytes));
      return publicId;
    },
    async remove(publicId) {
      requireUp();
      storage.removed.push(publicId);
      storage.files.delete(publicId);
    },
    urls: (publicId) => ({
      url: `https://captures.test/${publicId}?size=full`,
      thumbUrl: `https://captures.test/${publicId}?size=thumb`,
    }),
    reset() {
      storage.files.clear();
      storage.removed.length = 0;
      storage.down = false;
    },
  };
  return storage;
}
