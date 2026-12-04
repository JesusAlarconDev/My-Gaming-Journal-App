/*
 * Cloudinary as the place of the screenshots (ADR-006), with its REST API and nothing else. Files
 * are `authenticated`: neither they nor their versions can be seen without a signed address.
 * Checked with the real account (013, B3).
 */
import { randomUUID } from 'node:crypto';
import { StorageUnavailableError, type CaptureStorage } from '../storage';
import { captureUrls } from './signedUrl';

export interface CloudinaryOptions {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createCloudinaryStorage({
  cloudName,
  apiKey,
  apiSecret,
  folder,
  fetch: send = fetch,
  timeoutMs = 20_000,
}: CloudinaryOptions): CaptureStorage {
  const authorization = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;

  /** The answer's body; any failure is `StorageUnavailableError`. */
  const call = async (action: 'upload' | 'destroy', fields: Record<string, string | Blob>) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    let response: Response;
    let body: unknown;
    try {
      response = await send(`https://api.cloudinary.com/v1_1/${cloudName}/image/${action}`, {
        method: 'POST',
        headers: { Authorization: authorization },
        body: form,
        signal: AbortSignal.timeout(timeoutMs),
      });
      body = await response.json();
    } catch {
      throw new StorageUnavailableError(`Cloudinary could not be reached (${action})`);
    }
    if (!response.ok || typeof body !== 'object' || body === null) {
      throw new StorageUnavailableError(`Cloudinary answered ${response.status} (${action})`);
    }
    return body as Record<string, unknown>;
  };

  return {
    async put(bytes, format) {
      const publicId = `${folder}/${randomUUID()}`;
      const body = await call('upload', {
        file: new Blob([new Uint8Array(bytes)], { type: `image/${format}` }),
        public_id: publicId,
        type: 'authenticated',
        overwrite: 'false',
      });
      if (body.public_id !== publicId) {
        throw new StorageUnavailableError('Cloudinary did not keep the file as asked (upload)');
      }
      return publicId;
    },
    async remove(publicId) {
      const body = await call('destroy', {
        public_id: publicId,
        type: 'authenticated',
        invalidate: 'true',
      });
      if (body.result !== 'ok' && body.result !== 'not found') {
        throw new StorageUnavailableError('Cloudinary did not remove the file (destroy)');
      }
    },
    urls: (publicId) => captureUrls(cloudName, apiSecret, publicId),
  };
}
