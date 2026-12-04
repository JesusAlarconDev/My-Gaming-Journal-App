import { CAPTURE_MAX_BYTES } from '@game-journal/contracts';
import request from 'supertest';
import { createApp } from '../app';
import { DEFAULT_RATE_LIMITS } from '../middlewares/rateLimits';
import { CaptureModel } from '../models/Capture.model';
import {
  TEST_JWT_SECRET,
  TEST_RATE_LIMITS,
  anonymous,
  api,
  errorCode,
  expectNoInternalFields,
  signedInUser,
  testCaptures,
  testCatalog,
  testPlayer,
  withTestPlayer,
} from '../test/api';
import { withTestDatabase } from '../test/db';
import { insertGame } from '../test/factories';
import { jpeg, png, vp8, webpFile } from '../test/images';

withTestDatabase();
withTestPlayer();

const send = (bytes: Buffer, type: string) =>
  api().post('/api/v1/captures').set('Content-Type', type).send(bytes);
const uploadOne = async () => (await send(png(), 'image/png')).body.id as string;

describe('POST /captures (CA 9, CA 10)', () => {
  it.each([
    ['image/jpeg', jpeg()],
    ['image/png', png()],
    ['image/webp', webpFile(vp8(64, 36))],
  ])('keeps a %s and answers 201 with its addresses', async (type, bytes) => {
    const response = await send(bytes, type);
    expect(response.status).toBe(201);
    expect(Object.keys(response.body).sort()).toEqual(['id', 'thumbUrl', 'url']);
    expectNoInternalFields(response);
    expect(testCaptures.files.size).toBe(1);
  });

  it('goes by what the file is, not by what it says', async () => {
    expect((await send(png(), 'image/jpeg')).status).toBe(201);
    const response = await send(Buffer.from('just some text'), 'image/jpeg');
    expect(response.status).toBe(415);
    expect(errorCode(response)).toBe('unsupported_image');
  });

  it.each(['image/gif', 'text/plain', 'application/json', 'application/octet-stream'])(
    'refuses a %s body',
    async (type) => {
      const response = await send(Buffer.from('{}'), type);
      expect(response.status).toBe(415);
      expect(errorCode(response)).toBe('unsupported_image');
    },
  );

  it('refuses an empty request', async () => {
    const response = await api().post('/api/v1/captures').set('Content-Type', 'image/png');
    expect(errorCode(response)).toBe('unsupported_image');
  });

  it('takes 10 MB and not one byte more', async () => {
    const atLimit = Buffer.concat([png(), Buffer.alloc(CAPTURE_MAX_BYTES - png().length)]);
    expect((await send(atLimit, 'image/png')).status).toBe(201);
    const response = await send(Buffer.alloc(CAPTURE_MAX_BYTES + 1), 'image/png');
    expect(response.status).toBe(413);
    expect(errorCode(response)).toBe('image_too_large');
  });

  it('needs a session', async () => {
    const response = await anonymous()
      .post('/api/v1/captures')
      .set('Content-Type', 'image/png')
      .send(png());
    expect(response.status).toBe(401);
    expect(testCaptures.files.size).toBe(0);
  });

  it('answers storage_unavailable without details, and the rest keeps working', async () => {
    testCaptures.down = true;
    const response = await send(png(), 'image/png');
    expect(response.status).toBe(503);
    expect(errorCode(response)).toBe('storage_unavailable');
    expect(response.body.error.details).toBeUndefined();
    expect((await api().get('/api/v1/entries')).status).toBe(200);
  });

  it('refuses the 61st upload in an hour, only to that player', async () => {
    expect(DEFAULT_RATE_LIMITS.captures).toEqual({ windowMs: 60 * 60_000, limit: 60 });
    const app = createApp({
      jwtSecret: TEST_JWT_SECRET,
      catalog: testCatalog,
      captures: testCaptures,
      rateLimits: { ...TEST_RATE_LIMITS, captures: DEFAULT_RATE_LIMITS.captures },
    });
    const [first, second] = [await signedInUser(), await signedInUser()];
    const post = (token: string) =>
      request(app)
        .post('/api/v1/captures')
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'image/png')
        .send(png());
    for (let i = 0; i < 60; i += 1) expect((await post(first.accessToken)).status).toBe(201);
    const refused = await post(first.accessToken);
    expect(refused.status).toBe(429);
    expect(errorCode(refused)).toBe('rate_limited');
    expect((await post(second.accessToken)).status).toBe(201);
  });
});

describe('captures in entries (CA 3, CA 6)', () => {
  const newGame = async (title = 'Hades') =>
    (await insertGame(await testPlayer(), { title }))._id.toString();

  it('creates, edits and adds from the catalogue with them', async () => {
    const [a, b] = [await uploadOne(), await uploadOne()];
    const created = await api()
      .post('/api/v1/entries')
      .send({ gameId: await newGame(), status: 'playing', captureIds: [a] });
    expect(created.status).toBe(201);
    expect(created.body.captures).toHaveLength(1);
    expectNoInternalFields(created);

    const edited = await api()
      .put(`/api/v1/entries/${created.body.id}`)
      .send({ status: 'playing', captureIds: [b, a] });
    expect(edited.body.captures.map((capture: { id: string }) => capture.id)).toEqual([b, a]);

    const c = await uploadOne();
    const fromCatalog = await api()
      .post('/api/v1/entries/from-catalog')
      .send({ igdbId: 101, status: 'playing', captureIds: [c] });
    expect(fromCatalog.status).toBe(201);
    expect(fromCatalog.body.entry.captures).toHaveLength(1);
  });

  it('refuses four of them', async () => {
    const response = await api()
      .post('/api/v1/entries')
      .send({ gameId: await newGame(), status: 'playing', captureIds: ['a', 'b', 'c', 'd'] });
    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('invalid');
  });

  it('removes one right away and answers the entry', async () => {
    const [a, b] = [await uploadOne(), await uploadOne()];
    const { body: entry } = await api()
      .post('/api/v1/entries')
      .send({ gameId: await newGame(), status: 'playing', captureIds: [a, b] });

    const response = await api().delete(`/api/v1/entries/${entry.id}/captures/${a}`);
    expect(response.status).toBe(200);
    expect(response.body.captures).toEqual([entry.captures[1]]);
    expectNoInternalFields(response);
    expect(await CaptureModel.countDocuments()).toBe(1);

    for (const path of [`${entry.id}/captures/${a}`, `${entry.id}/captures/nope`]) {
      expect(errorCode(await api().delete(`/api/v1/entries/${path}`))).toBe('not_found');
    }
  });
});
