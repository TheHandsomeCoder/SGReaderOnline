import Jimp from 'jimp';
import { BinaryReader } from './BinaryReader.js';
import { SGBitmap } from './SGBitmap.js';

const ISOMETRIC_TILE_WIDTH = 58;
const ISOMETRIC_TILE_HEIGHT = 30;
const ISOMETRIC_TILE_BYTES = 1800;
const ISOMETRIC_LARGE_TILE_WIDTH = 78;
const ISOMETRIC_LARGE_TILE_HEIGHT = 40;
const ISOMETRIC_LARGE_TILE_BYTES = 3200;

class SGImageRecord {
  offset: number;
  length: number;
  uncompressedLength: number;
  invertOffset: number;
  width: number;
  height: number;
  type: number;
  flags: Buffer;
  bitmapId: number;
  alphaOffset: number;
  alphaLength: number;

  constructor(reader: BinaryReader, includeAlpha: boolean) {
    this.offset = reader.readUInt32LE();
    this.length = reader.readUInt32LE();
    this.uncompressedLength = reader.readUInt32LE();
    reader.skip(4); // 4 zero bytes
    this.invertOffset = reader.readInt32LE();
    this.width = reader.readInt16LE();
    this.height = reader.readInt16LE();
    reader.skip(26); // 26 unknown bytes
    this.type = reader.readUInt16LE();
    this.flags = reader.readBytes(4);
    this.bitmapId = reader.readUInt8();
    reader.skip(7); // 3 bytes + 4 zero bytes

    if (includeAlpha) {
      this.alphaOffset = reader.readUInt32LE();
      this.alphaLength = reader.readUInt32LE();
    } else {
      this.alphaOffset = 0;
      this.alphaLength = 0;
    }
  }
}

export class SGImage {
  imageId: number;
  record: SGImageRecord;
  workRecord: SGImageRecord;
  invert: boolean;
  parent: SGBitmap | null;
  error: string;

  constructor(id: number, reader: BinaryReader, includeAlpha: boolean) {
    this.imageId = id;
    this.record = new SGImageRecord(reader, includeAlpha);
    this.workRecord = this.record;
    this.invert = this.record.invertOffset !== 0;
    this.parent = null;
    this.error = '';
  }

  invertOffset(): number {
    return this.record.invertOffset;
  }

  bitmapId(): number {
    return this.workRecord ? this.workRecord.bitmapId : this.record.bitmapId;
  }

  description(): string {
    return `${this.workRecord.width}x${this.workRecord.height}`;
  }

  fullDescription(): string {
    const rec = this.workRecord;
    return `ID ${this.imageId}: offset ${rec.offset}, length ${rec.length}, width ${rec.width}, height ${rec.height}, type ${rec.type}, ${rec.flags[0] ? 'external' : 'internal'}`;
  }

  setInvertImage(invert: SGImage): void {
    this.workRecord = invert.record;
  }

  setParent(parent: SGBitmap): void {
    this.parent = parent;
  }

  errorMessage(): string {
    return this.error;
  }

  setError(message: string): void {
    console.log(message);
    this.error = message;
  }

  async getImage(): Promise<Jimp | null> {
    // Trivial checks
    if (!this.parent) {
      this.setError('Image has no bitmap parent');
      return null;
    }

    if (this.workRecord.width <= 0 || this.workRecord.height <= 0) {
      this.setError(`Width or height invalid (${this.workRecord.width} x ${this.workRecord.height})`);
      return null;
    } else if (this.workRecord.length <= 0) {
      this.setError('No image data available');
      return null;
    }

    const buffer = await this.fillBuffer();
    if (!buffer) {
      console.log('Unable to load buffer');
      return null;
    }

    // Create a new Jimp image with transparent background
    const img = new Jimp(this.workRecord.width, this.workRecord.height, 0x00000000);

    switch (this.workRecord.type) {
      case 0:
      case 1:
      case 10:
      case 12:
      case 13:
        this.loadPlainImage(img, buffer);
        break;

      case 30:
        this.loadIsometricImage(img, buffer);
        break;

      case 256:
      case 257:
      case 276:
        this.loadSpriteImage(img, buffer);
        break;

      default:
        console.warn(`Unknown image type: ${this.workRecord.type}`);
        break;
    }

    if (this.workRecord.alphaLength) {
      const alphaBuffer = buffer.slice(this.workRecord.length, this.workRecord.length + this.workRecord.alphaLength);
      this.loadAlphaMask(img, alphaBuffer);
    }

    if (this.invert) {
      img.mirror(true, false);
    }

    return img;
  }

  async fillBuffer(): Promise<Buffer | null> {
    if (!this.parent) {
      return null;
    }

    const file = await this.parent.openFile(this.workRecord.flags[0]);
    if (!file) {
      this.setError('Unable to open 555 file');
      return null;
    }

    const dataLength = this.workRecord.length + this.workRecord.alphaLength;
    if (dataLength <= 0) {
      console.log(`Data length: ${dataLength}`);
    }

    // Somehow externals have 1 byte added to their offset
    const offset = this.workRecord.offset - this.workRecord.flags[0];
    const buffer = file.slice(offset, offset + dataLength);

    if (buffer.length < dataLength) {
      if (buffer.length + 4 === dataLength && offset + buffer.length >= file.length) {
        // Exception for some C3 graphics: last image is 'missing' 4 bytes
        const paddedBuffer = Buffer.alloc(dataLength);
        buffer.copy(paddedBuffer);
        return paddedBuffer;
      } else {
        this.setError(`Unable to read ${dataLength} bytes from file (read ${buffer.length} bytes)`);
        return null;
      }
    }

    return buffer;
  }

  loadPlainImage(img: Jimp, buffer: Buffer): void {
    // Check whether the image data is OK
    if (this.workRecord.height * this.workRecord.width * 2 !== this.workRecord.length) {
      this.setError("Image data length doesn't match image size");
      return;
    }

    let i = 0;
    for (let y = 0; y < this.workRecord.height; y++) {
      for (let x = 0; x < this.workRecord.width; x++, i += 2) {
        const color555 = buffer[i] | (buffer[i + 1] << 8);
        this.set555Pixel(img, x, y, color555);
      }
    }
  }

  loadIsometricImage(img: Jimp, buffer: Buffer): void {
    this.writeIsometricBase(img, buffer);
    const transparentStart = this.workRecord.uncompressedLength;
    const transparentLength = this.workRecord.length - this.workRecord.uncompressedLength;
    this.writeTransparentImage(img, buffer.slice(transparentStart), transparentLength);
  }

  loadSpriteImage(img: Jimp, buffer: Buffer): void {
    this.writeTransparentImage(img, buffer, this.workRecord.length);
  }

  loadAlphaMask(img: Jimp, buffer: Buffer): void {
    let i = 0;
    let x = 0, y = 0;
    const width = img.bitmap.width;
    const length = this.workRecord.alphaLength;

    while (i < length) {
      const c = buffer[i++];
      if (c === 255) {
        // The next byte is the number of pixels to skip
        x += buffer[i++];
        while (x >= width) {
          y++;
          x -= width;
        }
      } else {
        // 'c' is the number of image data bytes
        for (let j = 0; j < c; j++, i++) {
          this.setAlphaPixel(img, x, y, buffer[i]);
          x++;
          if (x >= width) {
            y++;
            x = 0;
          }
        }
      }
    }
  }

  writeIsometricBase(img: Jimp, buffer: Buffer): void {
    const width = img.bitmap.width;
    const height = Math.floor((width + 2) / 2); // 58 -> 30, 118 -> 60, etc
    const heightOffset = img.bitmap.height - height;
    let yOffset = heightOffset;

    let size = this.workRecord.flags[3];

    if (size === 0) {
      // Derive the tile size from the height
      if (height % ISOMETRIC_TILE_HEIGHT === 0) {
        size = height / ISOMETRIC_TILE_HEIGHT;
      } else if (height % ISOMETRIC_LARGE_TILE_HEIGHT === 0) {
        size = height / ISOMETRIC_LARGE_TILE_HEIGHT;
      }
    }

    if (size === 0) {
      this.setError(`Unknown isometric tile size: height ${height}`);
      return;
    }

    // Determine whether we should use regular or large tiles
    let tileBytes: number, tileHeight: number, tileWidth: number;
    if (ISOMETRIC_TILE_HEIGHT * size === height) {
      tileBytes = ISOMETRIC_TILE_BYTES;
      tileHeight = ISOMETRIC_TILE_HEIGHT;
      tileWidth = ISOMETRIC_TILE_WIDTH;
    } else if (ISOMETRIC_LARGE_TILE_HEIGHT * size === height) {
      tileBytes = ISOMETRIC_LARGE_TILE_BYTES;
      tileHeight = ISOMETRIC_LARGE_TILE_HEIGHT;
      tileWidth = ISOMETRIC_LARGE_TILE_WIDTH;
    } else {
      this.setError(`Unknown tile size: ${2 * height / size} (height ${height}, width ${width}, size ${size})`);
      return;
    }

    // Check if buffer length is enough
    if ((width + 2) * height !== this.workRecord.uncompressedLength) {
      this.setError(`Data length doesn't match footprint size: ${(width + 2) * height} vs ${this.workRecord.uncompressedLength}`);
      return;
    }

    let i = 0;
    for (let y = 0; y < (size + (size - 1)); y++) {
      const xOffset = (y < size ? (size - y - 1) : (y - size + 1)) * tileHeight;
      const tilesInRow = y < size ? y + 1 : 2 * size - y - 1;

      for (let x = 0; x < tilesInRow; x++, i++) {
        this.writeIsometricTile(img, buffer.slice(i * tileBytes),
          xOffset + x * (tileWidth + 2), yOffset, tileWidth, tileHeight);
      }
      yOffset += tileHeight / 2;
    }
  }

  writeIsometricTile(img: Jimp, buffer: Buffer, offsetX: number, offsetY: number, tileWidth: number, tileHeight: number): void {
    const halfHeight = Math.floor(tileHeight / 2);
    let i = 0;

    for (let y = 0; y < halfHeight; y++) {
      const start = tileHeight - 2 * (y + 1);
      const end = tileWidth - start;
      for (let x = start; x < end; x++, i += 2) {
        const color555 = buffer[i] | (buffer[i + 1] << 8);
        this.set555Pixel(img, offsetX + x, offsetY + y, color555);
      }
    }

    for (let y = halfHeight; y < tileHeight; y++) {
      const start = 2 * y - tileHeight;
      const end = tileWidth - start;
      for (let x = start; x < end; x++, i += 2) {
        const color555 = buffer[i] | (buffer[i + 1] << 8);
        this.set555Pixel(img, offsetX + x, offsetY + y, color555);
      }
    }
  }

  writeTransparentImage(img: Jimp, buffer: Buffer, length: number): void {
    let i = 0;
    let x = 0, y = 0;
    const width = img.bitmap.width;

    while (i < length) {
      const c = buffer[i++];
      if (c === 255) {
        // The next byte is the number of pixels to skip
        x += buffer[i++];
        while (x >= width) {
          y++;
          x -= width;
        }
      } else {
        // 'c' is the number of image data bytes
        for (let j = 0; j < c; j++, i += 2) {
          const color555 = buffer[i] | (buffer[i + 1] << 8);
          this.set555Pixel(img, x, y, color555);
          x++;
          if (x >= width) {
            y++;
            x = 0;
          }
        }
      }
    }
  }

  set555Pixel(img: Jimp, x: number, y: number, color: number): void {
    // Check for transparent color
    if (color === 0xf81f) {
      return;
    }

    // Convert from 555 RGB to 888 RGB
    // Red: bits 11-15, should go to bits 17-24
    const r = ((color & 0x7c00) >> 7) | ((color & 0x7000) >> 12);
    // Green: bits 6-10, should go to bits 9-16
    const g = ((color & 0x3e0) >> 2) | ((color & 0x300) >> 7);
    // Blue: bits 1-5, should go to bits 1-8
    const b = ((color & 0x1f) << 3) | ((color & 0x1c) >> 2);

    // Jimp uses RGBA format
    const rgba = Jimp.rgbaToInt(r, g, b, 255);
    img.setPixelColor(rgba, x, y);
  }

  setAlphaPixel(img: Jimp, x: number, y: number, color: number): void {
    // Only the first five bits of the alpha channel are used
    const alpha = ((color & 0x1f) << 3) | ((color & 0x1c) >> 2);

    // Get the current pixel color
    const currentColor = img.getPixelColor(x, y);
    const rgba = Jimp.intToRGBA(currentColor);

    // Set new alpha but keep RGB
    const newColor = Jimp.rgbaToInt(rgba.r, rgba.g, rgba.b, alpha);
    img.setPixelColor(newColor, x, y);
  }
}
