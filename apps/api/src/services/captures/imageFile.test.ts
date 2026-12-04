import {
  GPS_TEXT,
  JFIF,
  SCAN_DATA,
  exifBlock,
  jpeg,
  jpegSegment,
  png,
  pngChunk,
  vp8,
  vp8l,
  vp8x,
  webpChunk,
  webpFile,
} from '../../test/images';
import { imageSize, sniffImage, stripMetadata } from './imageFile';

const text = (value: string) => Buffer.from(value, 'latin1');
const has = (bytes: Buffer, value: string) => bytes.includes(text(value));

describe('sniffImage and imageSize (RF-7, RF-8)', () => {
  it.each([
    ['jpeg', jpeg({ width: 1920, height: 1080 })],
    ['png', png({ width: 1920, height: 1080 })],
    ['webp', webpFile(vp8(1920, 1080))],
    ['webp', webpFile(vp8l(1920, 1080))],
    ['webp', webpFile(vp8x(1920, 1080, 0), vp8(1920, 1080))],
  ] as const)('reads a %s and its size', (format, bytes) => {
    expect(sniffImage(bytes)).toBe(format);
    expect(imageSize(bytes, format)).toEqual({ width: 1920, height: 1080 });
  });

  it('does not take other things for a picture', () => {
    for (const bytes of [text('hello, not a picture'), text('GIF89a......'), Buffer.alloc(0)]) {
      expect(sniffImage(bytes)).toBeUndefined();
    }
  });

  it.each([
    ['jpeg', jpeg()],
    ['png', png()],
    ['webp', webpFile(vp8(64, 36))],
  ] as const)('says a %s cut short is damaged', (format, whole) => {
    for (const cut of [whole.subarray(0, 12), whole.subarray(0, whole.length - 3)]) {
      expect(imageSize(cut, format)).toBeUndefined();
      expect(stripMetadata(cut, format)).toBeUndefined();
    }
  });

  it('says a picture without size or without data is damaged', () => {
    expect(imageSize(png({ width: 0 }), 'png')).toBeUndefined();
    expect(imageSize(webpFile(vp8x(64, 36, 0)), 'webp')).toBeUndefined();
  });
});

describe('stripMetadata of a JPEG (CA 13)', () => {
  const icc = jpegSegment(0xe2, text('ICC_PROFILE\0colours'));
  const adobe = jpegSegment(0xee, text('Adobe\0'));
  const dirty = jpeg({
    segments: [
      jpegSegment(0xe1, exifBlock(1)),
      jpegSegment(0xe1, text('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>')),
      icc,
      jpegSegment(0xed, text('Photoshop 3.0\0author')),
      jpegSegment(0xfe, text('a comment')),
      jpegSegment(0xe2, text('MPF\0other images')),
      adobe,
    ],
    trailing: Buffer.concat([text('\xff\xd8 a second picture '), text(GPS_TEXT)]),
  });

  it('removes Exif, XMP, IPTC, comments and whatever follows the picture', () => {
    const clean = stripMetadata(dirty, 'jpeg')!;
    for (const gone of [GPS_TEXT, 'Exif', 'xmpmeta', 'author', 'a comment', 'other images']) {
      expect(has(clean, gone), gone).toBe(false);
    }
    expect(clean.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
  });

  it('keeps the colour blocks and the picture data as they were', () => {
    const clean = stripMetadata(dirty, 'jpeg')!;
    for (const kept of [JFIF, icc, adobe, SCAN_DATA]) expect(clean.includes(kept)).toBe(true);
    expect(imageSize(clean, 'jpeg')).toEqual({ width: 64, height: 36 });
  });

  it('leaves a picture without metadata byte for byte', () => {
    expect(stripMetadata(jpeg(), 'jpeg')).toEqual(jpeg());
  });

  it('keeps the orientation of a phone photo, and only that', () => {
    const photo = jpeg({ segments: [jpegSegment(0xe1, exifBlock(6))] });
    const clean = stripMetadata(photo, 'jpeg')!;
    expect(has(clean, GPS_TEXT)).toBe(false);
    // JFIF first, then an Exif block with one entry: orientation 6.
    const at = clean.indexOf(text('Exif\0\0'));
    expect(at).toBe(2 + JFIF.length + 4);
    expect(clean.readUInt16BE(at + 6 + 10)).toBe(0x0112);
    expect(clean.readUInt16BE(at + 6 + 18)).toBe(6);
    // Cleaning again changes nothing.
    expect(stripMetadata(clean, 'jpeg')).toEqual(clean);
  });
});

describe('stripMetadata of a PNG (CA 13)', () => {
  const dirty = png({
    chunks: [
      pngChunk('eXIf', text(GPS_TEXT)),
      pngChunk('tEXt', text('Author\0Alex')),
      pngChunk('iTXt', text('XML:com.adobe.xmp\0<xmp/>')),
      pngChunk('zTXt', text('Comment\0zipped')),
      pngChunk('tIME', Buffer.from([7, 234, 12, 3, 10, 0, 0])),
      pngChunk('caBX', text('content credentials')),
      pngChunk('sRGB', Buffer.from([0])),
    ],
  });

  it('keeps only what draws the picture', () => {
    const clean = stripMetadata(Buffer.concat([dirty, text(GPS_TEXT)]), 'png')!;
    expect(clean).toEqual(png({ chunks: [pngChunk('sRGB', Buffer.from([0]))] }));
    expect(imageSize(clean, 'png')).toEqual({ width: 64, height: 36 });
  });
});

describe('stripMetadata of a WebP (CA 13)', () => {
  const picture = vp8(64, 36);
  const profile = webpChunk('ICCP', text('colours'));
  const dirty = webpFile(
    vp8x(64, 36, 0x20 | 0x08 | 0x04),
    profile,
    picture,
    webpChunk('EXIF', text(GPS_TEXT)),
    webpChunk('XMP ', text('<xmp/>')),
  );

  it('removes Exif and XMP, their flags, and corrects the length', () => {
    const clean = stripMetadata(dirty, 'webp')!;
    expect(clean).toEqual(webpFile(vp8x(64, 36, 0x20), profile, picture));
    expect(clean.readUInt32LE(4)).toBe(clean.length - 8);
    expect(imageSize(clean, 'webp')).toEqual({ width: 64, height: 36 });
  });
});
