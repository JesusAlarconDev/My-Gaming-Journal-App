import { Types } from 'mongoose';
import request from 'supertest';
import type { Response } from 'supertest';
import { createApp } from '../app';
import { defaultUserId } from '../services/users.service';

const app = createApp({ corsOrigin: 'http://localhost:5173' });

/** Requests against the whole app, without opening a port. */
export function api() {
  return request(app);
}

/** The default player, created if the database has none yet, as the API does. */
export async function defaultUser(): Promise<Types.ObjectId> {
  return new Types.ObjectId(await defaultUserId());
}

const INTERNAL_FIELDS = new Set(['_id', '__v', 'deletedAt', 'normalizedTitle', 'deletedWithGame']);

function internalFieldsIn(value: unknown, path = 'body'): string[] {
  if (Array.isArray(value))
    return value.flatMap((item, i) => internalFieldsIn(item, `${path}[${i}]`));
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, field]) => [
    ...(INTERNAL_FIELDS.has(key) ? [`${path}.${key}`] : []),
    ...internalFieldsIn(field, `${path}.${key}`),
  ]);
}

/** No response may show how documents are stored (CA-8). */
export function expectNoInternalFields(response: Response): void {
  expect(internalFieldsIn(response.body)).toEqual([]);
}

/** The error code of an error response, after checking its shape. */
export function errorCode(response: Response): string {
  expect(response.body).toEqual({
    error: expect.objectContaining({ code: expect.any(String), message: expect.any(String) }),
  });
  return response.body.error.code;
}
