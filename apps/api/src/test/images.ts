/*
 * Tiny pictures built byte by byte, so tests know exactly what is inside them. Their compressed
 * data is made up: nothing in the API decodes it.
 */
import { crc32 } from 'node:zlib';

const bytes = (...values: number[]) => Buffer.from(values);
const text = (value: string) => Buffer.from(value, 'latin1');
const uint16 = (value: number) => bytes(value >> 8, value & 0xff);
const uint32 = (value: number) => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(value);
  return buffer;
};
const uint32LE = (value: number) => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value);
  return buffer;
};

/* JPEG */

export const jpegSegment = (marker: number, data: Buffer) =>
  Buffer.concat([bytes(0xff, marker), uint16(data.length + 2), data]);

/** Recognisable text standing for the private data of a photo. */
export const GPS_TEXT = 'GPS 10.4806,-66.9036';

/** An Exif block (little-endian) with an orientation and some private text after it. */
export function exifBlock(orientation: number): Buffer {
  // prettier-ignore
  const tiff = bytes(
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00,
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  );
  return Buffer.concat([text('Exif\0\0'), tiff, text(GPS_TEXT)]);
}

export const JFIF = jpegSegment(0xe0, Buffer.concat([text('JFIF\0'), bytes(1, 1, 0, 0, 1, 0, 1)]));
/** Compressed data with a stuffed byte and a restart marker, which are not the end of it. */
export const SCAN_DATA = bytes(0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78);

export function jpeg({
  width = 64,
  height = 36,
  segments = [] as Buffer[],
  trailing = Buffer.alloc(0),
} = {}): Buffer {
  const frame = jpegSegment(
    0xc0,
    Buffer.concat([bytes(8), uint16(height), uint16(width), bytes(1, 1, 0x11, 0)]),
  );
  return Buffer.concat([
    bytes(0xff, 0xd8),
    JFIF,
    ...segments,
    frame,
    jpegSegment(0xda, bytes(1, 1, 0, 0, 63, 0)),
    SCAN_DATA,
    bytes(0xff, 0xd9),
    trailing,
  ]);
}

/* PNG */

export function pngChunk(type: string, data: Buffer = Buffer.alloc(0)): Buffer {
  const body = Buffer.concat([text(type), data]);
  return Buffer.concat([uint32(data.length), body, uint32(crc32(body))]);
}

export function png({ width = 64, height = 36, chunks = [] as Buffer[] } = {}): Buffer {
  return Buffer.concat([
    bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    pngChunk('IHDR', Buffer.concat([uint32(width), uint32(height), bytes(8, 2, 0, 0, 0)])),
    ...chunks,
    pngChunk('IDAT', bytes(0x78, 0x01, 0x01, 0x00)),
    pngChunk('IEND'),
  ]);
}

/* WebP */

export function webpChunk(type: string, data: Buffer): Buffer {
  return Buffer.concat([text(type), uint32LE(data.length), data, Buffer.alloc(data.length % 2)]);
}

export function webpFile(...chunks: Buffer[]): Buffer {
  const body = Buffer.concat([text('WEBP'), ...chunks]);
  return Buffer.concat([text('RIFF'), uint32LE(body.length), body]);
}

/** A lossy picture chunk of that size. */
export function vp8(width: number, height: number): Buffer {
  const data = Buffer.alloc(11);
  data.set([0, 0, 0, 0x9d, 0x01, 0x2a]);
  data.writeUInt16LE(width, 6);
  data.writeUInt16LE(height, 8);
  return webpChunk('VP8 ', data);
}

/** A lossless picture chunk of that size. */
export function vp8l(width: number, height: number): Buffer {
  const data = Buffer.alloc(6);
  data[0] = 0x2f;
  data.writeUInt32LE((width - 1) | ((height - 1) << 14), 1);
  return webpChunk('VP8L', data);
}

/** The header of an extended file; `flags` as in the specification (ICC 0x20, Exif 0x08, XMP 0x04). */
export function vp8x(width: number, height: number, flags: number): Buffer {
  const data = Buffer.alloc(10);
  data[0] = flags;
  data.writeUIntLE(width - 1, 4, 3);
  data.writeUIntLE(height - 1, 7, 3);
  return webpChunk('VP8X', data);
}
