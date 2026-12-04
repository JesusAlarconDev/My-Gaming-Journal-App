/*
 * Development only: asks the real Cloudinary to check what the documentation does not settle
 * (013, B3). Run from apps/api:
 *   npx tsx --env-file=.env src/scripts/captureProbe.ts
 * It uploads two small pictures it makes itself, asks for them and deletes them. It prints status
 * codes and the answers' fields, never the credentials or a signed address.
 */
import { randomUUID } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { captureUrls, signedUrl } from '../services/captures/cloudinary/signedUrl';

const {
  CLOUDINARY_CLOUD_NAME: cloudName,
  CLOUDINARY_API_KEY: apiKey,
  CLOUDINARY_API_SECRET: apiSecret,
  CLOUDINARY_FOLDER: folder = 'game-journal-dev',
} = process.env;

if (!cloudName || !apiKey || !apiSecret) {
  console.error('Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.');
  process.exit(1);
}

const API = `https://api.cloudinary.com/v1_1/${cloudName}/image`;
const authorization = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(data.length, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), body.length + 4);
  return chunk;
}

/** A gradient PNG. Not compressed, so its weight is about `width * height * 3` bytes. */
function makePng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: RGB
  const row = 1 + width * 3;
  const pixels = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      pixels.set([x % 256, y % 256, 128], y * row + 1 + x * 3);
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels, { level: 0 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function call(action: 'upload' | 'destroy', fields: Record<string, string | Blob>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  const response = await fetch(`${API}/${action}`, {
    method: 'POST',
    headers: { Authorization: authorization },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: response.status, body };
}

const upload = (publicId: string, bytes: Buffer) =>
  call('upload', {
    file: new Blob([new Uint8Array(bytes)], { type: 'image/png' }),
    public_id: publicId,
    type: 'authenticated',
    overwrite: 'false',
  });

const destroy = (publicId: string) =>
  call('destroy', { public_id: publicId, type: 'authenticated', invalidate: 'true' });

async function ask(label: string, url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  await response.arrayBuffer();
  const error = response.headers.get('x-cld-error');
  console.log(
    `${label}: ${response.status} ${response.headers.get('content-type') ?? ''}` +
      (error ? ` (${error})` : ''),
  );
}

const publicId = `${folder}/probe-${randomUUID()}`;
const small = makePng(640, 360);

console.log('## Upload as authenticated');
const created = await upload(publicId, small);
console.log(`status ${created.status}`);
const { type, format, width, height, bytes, public_id: stored, secure_url } = created.body;
console.log({ type, format, width, height, bytes, publicIdKept: stored === publicId });
console.log('error:', created.body.error ?? 'none');
console.log('delivery type in its address:', String(secure_url).includes('/authenticated/'));

if (created.status === 200) {
  const { url, thumbUrl } = captureUrls(cloudName, apiSecret, publicId);
  console.log('## Delivery');
  await ask('signed, frame version  (expect 200)', thumbUrl);
  await ask('signed, viewer version (expect 200)', url);
  await ask('without signature      (expect 401)', thumbUrl.replace(/s--[\w-]{8}--\//, ''));
  await ask('altered signature      (expect 401)', thumbUrl.replace(/s--.{8}--/, 's--AAAAAAAA--'));
  const other = signedUrl({
    cloudName,
    apiSecret,
    transformation: 'c_fill,w_800,h_600/f_auto,q_auto',
    publicId,
  }).replace('w_800', 'w_801');
  await ask('another size           (expect 401)', other);
  await ask(
    'original, unsigned     (expect 401)',
    `https://res.cloudinary.com/${cloudName}/image/authenticated/${publicId}`,
  );

  console.log('## Delete');
  const removed = await destroy(publicId);
  console.log(`status ${removed.status}`, removed.body);
  const again = await destroy(publicId);
  console.log(`again: status ${again.status}`, again.body);
}

console.log('## A file over 10 MB (the free plan is said to refuse it)');
const bigId = `${folder}/probe-big-${randomUUID()}`;
const big = makePng(2200, 1800);
console.log(`${(big.length / 1024 / 1024).toFixed(1)} MB`);
const refused = await upload(bigId, big);
console.log(`status ${refused.status}`, refused.body.error ?? 'accepted');
if (refused.status === 200) console.log('removed:', (await destroy(bigId)).body);
