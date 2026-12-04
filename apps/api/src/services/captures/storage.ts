import type { ImageFormat } from './imageFile';

/** Where the screenshots are kept, whoever provides it (ADR-006). Tests use a fake one. */
export interface CaptureStorage {
  /** Keeps a picture and answers the id it can be asked for or removed with. */
  put(bytes: Buffer, format: ImageFormat): Promise<string>;
  /** Removes it. Removing one that is not there is not an error. */
  remove(publicId: string): Promise<void>;
  /** The signed addresses of its two versions. It asks nothing of anyone. */
  urls(publicId: string): { url: string; thumbUrl: string };
}

/**
 * The storage could not do what was asked: unreachable or failing. Its message is for the developer
 * and never carries a credential.
 */
export class StorageUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}
