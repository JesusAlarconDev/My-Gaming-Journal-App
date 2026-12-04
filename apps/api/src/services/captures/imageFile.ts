/*
 * Reads the bytes of a screenshot: what it really is, how big it is, and the same picture without
 * its metadata (013 RF-7, RF-15). Nothing is decoded or compressed again.
 *
 * Only what is needed to draw the picture is kept. Anything unknown is left out, so a new kind of
 * metadata does not slip through, and so is whatever comes after the end of the picture (phones
 * append other images there, with their own data).
 */

export type ImageFormat = 'jpeg' | 'png' | 'webp';

export interface ImageSize {
  width: number;
  height: number;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The format by the first bytes; the file's name and declared type do not count. */
export function sniffImage(bytes: Buffer): ImageFormat | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (tag(bytes, 0) === 'RIFF' && tag(bytes, 8) === 'WEBP') return 'webp';
  return undefined;
}

const tag = (bytes: Buffer, at: number) => bytes.toString('latin1', at, at + 4);

interface Parsed {
  size: ImageSize;
  /** The picture without its metadata. */
  clean: Buffer;
}

/* ---------------------------------------------------------------------------------------- JPEG */

const isFrame = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

/** `marker` has no length after it: restarts, and the temporary marker. */
const standsAlone = (marker: number) => marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

/** The orientation an Exif block asks for (1 to 8), when it says one. */
function orientationOf(exif: Buffer): number | undefined {
  if (exif.toString('latin1', 0, 6) !== 'Exif\0\0') return undefined;
  const tiff = exif.subarray(6);
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
  if (tiff.length < 8) return undefined;
  const directory = u32(4);
  if (directory + 2 > tiff.length) return undefined;
  const entries = u16(directory);
  for (let i = 0; i < entries; i += 1) {
    const at = directory + 2 + i * 12;
    if (at + 12 > tiff.length) return undefined;
    if (u16(at) !== 0x0112) continue;
    const value = u16(at + 8);
    return value >= 1 && value <= 8 ? value : undefined;
  }
  return undefined;
}

/** An Exif block that only says how to turn the picture, so a phone photo is not shown sideways. */
function orientationSegment(orientation: number): Buffer {
  // prettier-ignore
  return Buffer.from([
    0xff, 0xe1, 0x00, 0x22,
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian TIFF, directory at 8
    0x00, 0x01, // one entry:
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // no other directory
  ]);
}

/** Of the application blocks, only the ones that change how the colours are drawn. */
function keptJpegSegment(marker: number, data: Buffer): boolean {
  if (marker === 0xfe) return false; // comment
  if (marker < 0xe0 || marker > 0xef) return true;
  if (marker === 0xe0) return data.toString('latin1', 0, 5) === 'JFIF\0';
  if (marker === 0xe2) return data.toString('latin1', 0, 12) === 'ICC_PROFILE\0';
  return marker === 0xee; // Adobe's colour transform
}

function parseJpeg(bytes: Buffer): Parsed | undefined {
  const kept: Buffer[] = [];
  let size: ImageSize | undefined;
  let orientation: number | undefined;
  let scanned = false;
  let at = 2;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) return undefined;
    const marker = bytes[at + 1]!;
    if (marker === 0xff) {
      at += 1; // fill byte
      continue;
    }
    if (marker === 0xd9) {
      if (!size || !scanned) return undefined;
      // The header goes first, and the orientation right after JFIF's, which has to lead.
      const jfif = kept[0]?.[1] === 0xe0 ? 1 : 0;
      if (orientation && orientation !== 1) kept.splice(jfif, 0, orientationSegment(orientation));
      const clean = Buffer.concat([bytes.subarray(0, 2), ...kept, bytes.subarray(at, at + 2)]);
      return { size, clean };
    }
    if (standsAlone(marker)) {
      kept.push(bytes.subarray(at, at + 2));
      at += 2;
      continue;
    }
    if (at + 4 > bytes.length) return undefined;
    const length = bytes.readUInt16BE(at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return undefined;
    const data = bytes.subarray(at + 4, end);
    if (marker === 0xe1) orientation ??= orientationOf(data);
    if (isFrame(marker)) {
      if (data.length < 5) return undefined;
      size = { height: data.readUInt16BE(1), width: data.readUInt16BE(3) };
    }
    if (keptJpegSegment(marker, data)) kept.push(bytes.subarray(at, end));
    at = end;
    if (marker !== 0xda) continue;
    // The compressed picture follows the scan header, up to the next marker that is not part of it.
    scanned = true;
    let next = at;
    while (next + 1 < bytes.length) {
      const following = bytes[next + 1]!;
      if (bytes[next] === 0xff && following !== 0x00 && !standsAlone(following)) break;
      next += 1;
    }
    if (next + 1 >= bytes.length) return undefined;
    kept.push(bytes.subarray(at, next));
    at = next;
  }
  return undefined; // no end: the file is cut short
}

/* ----------------------------------------------------------------------------------------- PNG */

const PNG_KEPT = new Set([
  'IHDR',
  'PLTE',
  'IDAT',
  'IEND',
  'tRNS',
  'cHRM',
  'gAMA',
  'iCCP',
  'sBIT',
  'sRGB',
  'cICP',
  'bKGD',
  'hIST',
  'pHYs',
  'sPLT',
]);

function parsePng(bytes: Buffer): Parsed | undefined {
  const kept: Buffer[] = [bytes.subarray(0, 8)];
  let size: ImageSize | undefined;
  let drawn = false;
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(at);
    const type = tag(bytes, at + 4);
    const end = at + 12 + length;
    if (end > bytes.length) return undefined;
    if (at === 8) {
      if (type !== 'IHDR' || length !== 13) return undefined;
      size = { width: bytes.readUInt32BE(at + 8), height: bytes.readUInt32BE(at + 12) };
    }
    if (type === 'IDAT') drawn = true;
    if (PNG_KEPT.has(type)) kept.push(bytes.subarray(at, end));
    if (type === 'IEND') {
      return size && drawn ? { size, clean: Buffer.concat(kept) } : undefined;
    }
    at = end;
  }
  return undefined;
}

/* ---------------------------------------------------------------------------------------- WebP */

const WEBP_KEPT = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

/** The bits of `VP8X` that announce Exif and XMP blocks. */
const WEBP_METADATA_FLAGS = 0x08 | 0x04;

function webpSize(type: string, data: Buffer): ImageSize | undefined {
  if (type === 'VP8X' && data.length >= 10) {
    return { width: data.readUIntLE(4, 3) + 1, height: data.readUIntLE(7, 3) + 1 };
  }
  if (type === 'VP8 ' && data.length >= 10 && data.readUIntBE(3, 3) === 0x9d012a) {
    return { width: data.readUInt16LE(6) & 0x3fff, height: data.readUInt16LE(8) & 0x3fff };
  }
  if (type === 'VP8L' && data.length >= 5 && data[0] === 0x2f) {
    const bits = data.readUInt32LE(1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return undefined;
}

function parseWebp(bytes: Buffer): Parsed | undefined {
  if (bytes.length < 12) return undefined;
  const total = bytes.readUInt32LE(4) + 8;
  if (total > bytes.length) return undefined;
  const kept: Buffer[] = [];
  let size: ImageSize | undefined;
  let drawn = false;
  let at = 12;
  while (at + 8 <= total) {
    const type = tag(bytes, at);
    const length = bytes.readUInt32LE(at + 4);
    if (at + 8 + length > total) return undefined;
    const end = Math.min(at + 8 + length + (length % 2), total);
    const data = bytes.subarray(at + 8, at + 8 + length);
    // An extended file says its canvas first; a simple one, the size of its only picture.
    size ??= webpSize(type, data);
    if (type === 'VP8 ' || type === 'VP8L' || type === 'ANMF') drawn = true;
    if (WEBP_KEPT.has(type)) {
      const chunk = Buffer.from(bytes.subarray(at, end));
      if (type === 'VP8X' && length > 0) chunk[8] = chunk[8]! & ~WEBP_METADATA_FLAGS;
      kept.push(chunk);
    }
    at = end;
  }
  if (!size || !drawn) return undefined;
  const body = Buffer.concat(kept);
  const header = Buffer.from(bytes.subarray(0, 12));
  header.writeUInt32LE(body.length + 4, 4);
  return { size, clean: Buffer.concat([header, body]) };
}

/* -------------------------------------------------------------------------------------------- */

const PARSERS = { jpeg: parseJpeg, png: parsePng, webp: parseWebp };

function parse(bytes: Buffer, format: ImageFormat): Parsed | undefined {
  const parsed = PARSERS[format](bytes);
  return parsed && parsed.size.width > 0 && parsed.size.height > 0 ? parsed : undefined;
}

/** Width and height; `undefined` when the picture is damaged. */
export function imageSize(bytes: Buffer, format: ImageFormat): ImageSize | undefined {
  return parse(bytes, format)?.size;
}

/** The same picture without its metadata; `undefined` when it is damaged. */
export function stripMetadata(bytes: Buffer, format: ImageFormat): Buffer | undefined {
  return parse(bytes, format)?.clean;
}
