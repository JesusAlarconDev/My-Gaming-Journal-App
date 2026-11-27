import { journalEntryInputSchema, type ApiErrorDetail } from '@game-journal/contracts';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorHandler } from './errorHandler';
import { validateBody, validateObjectId } from './validate';

function app() {
  const server = express();
  server.use(express.json());
  server.post('/entries', validateBody(journalEntryInputSchema), (req, res) => {
    res.json(req.body);
  });
  server.post('/titles', validateBody(z.object({ title: z.string() })), (req, res) => {
    res.json(req.body);
  });
  server.get('/games/:id', validateObjectId('id'), (req, res) => {
    res.json({ id: req.params.id });
  });
  server.use(errorHandler);
  return server;
}

describe('validateBody', () => {
  it('passes the parsed body on, without unknown fields', async () => {
    const response = await request(app())
      .post('/entries')
      .send({ gameId: 'g1', status: 'playing', userId: 'someone-else' });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ gameId: 'g1', status: 'playing' });
  });

  it('answers 400 invalid with a detail per field, as a dotted path', async () => {
    const response = await request(app())
      .post('/entries')
      .send({ gameId: 'g1', status: 'playing', rating: '5', categoryRatings: { music: 9 } });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid');
    const fields = (response.body.error.details as ApiErrorDetail[]).map((d) => d.field).sort();
    expect(fields).toEqual(['categoryRatings.music', 'rating']);
  });

  it('rejects an empty body and an array', async () => {
    expect((await request(app()).post('/titles')).status).toBe(400);
    expect(
      (
        await request(app())
          .post('/titles')
          .send([{ title: 'Hades' }])
      ).status,
    ).toBe(400);
  });

  it('rejects an object where text is expected', async () => {
    const response = await request(app())
      .post('/titles')
      .send({ title: { $gt: '' } });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe('title');
  });
});

describe('validateObjectId', () => {
  it('lets a valid ObjectId through', async () => {
    const response = await request(app()).get('/games/665f1c2b9a1e4d3f2c1b0a99');
    expect(response.status).toBe(200);
  });

  it('answers a malformed id with 404 not_found', async () => {
    const response = await request(app()).get('/games/abc');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });
});
