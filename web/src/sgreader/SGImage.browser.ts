import { BinaryReader } from './BinaryReader.browser';
import { SGBitmap } from './SGBitmap.browser';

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
  flags: Uint8Array;
  bitmapId: number;
  alphaOffset: number;
  alphaLength: number;
  // Animation fields
  animationSpriteCount: number;
  animationOffsetX: number;
  animationOffsetY: number;
  animationCanReverse: boolean;
  animationSpeedId: number;

  constructor(reader: BinaryReader, includeAlpha: boolean) {
    this.offset = reader.readUInt32LE();
    this.length = reader.readUInt32LE();
    this.uncompressedLength = reader.readUInt32LE();
    reader.skip(4); // 4 zero bytes
    this.invertOffset = reader.readInt32LE();
    this.width = reader.readInt16LE();
    this.height = reader.readInt16LE();

    // Parse animation data from the "26 unknown bytes"
    reader.skip(6); // 3 unknown shorts (offsets 24-29)
    this.animationSpriteCount = reader.readUInt16LE(); // offset 30-31
    reader.skip(2); // unknown short (offset 32-33)
    this.animationOffsetX = reader.readInt16LE(); // offset 34-35
    this.animationOffsetY = reader.readInt16LE(); // offset 36-37
    reader.skip(10); // unknown bytes (offset 38-47)
    this.animationCanReverse = reader.readUInt8() !== 0; // offset 48
    reader.skip(1); // unknown byte (offset 49)

    // Type is actually uint16 in practice (C++ implementation reads 2 bytes)
    this.type = reader.readUInt16LE(); // offset 50-51
    this.flags = reader.readBytes(4); // flags for compression, external, etc
    this.bitmapId = reader.readUInt8();
    reader.skip(1); // unknown byte
    this.animationSpeedId = reader.readUInt8();
    reader.skip(5); // remaining bytes to complete the 64-byte record

    if (includeAlpha) {
      this.alphaOffset = reader.readUInt32LE();
      this.alphaLength = reader.readUInt32LE();
    } else {
      this.alphaOffset = 0;
      this.alphaLength = 0;
    }
  }
}

// Browser-compatible Image data structure
class BrowserImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4); // RGBA
  }

  setPixelColor(x: number, y: number, r: number, g: number, b: number, a: number): void {
    const index = (y * this.width + x) * 4;
    this.data[index] = r;
    this.data[index + 1] = g;
    this.data[index + 2] = b;
    this.data[index + 3] = a;
  }

  getPixelColor(x: number, y: number): { r: number, g: number, b: number, a: number } {
    const index = (y * this.width + x) * 4;
    return {
      r: this.data[index],
      g: this.data[index + 1],
      b: this.data[index + 2],
      a: this.data[index + 3]
    };
  }

  mirror(horizontal: boolean, vertical: boolean): void {
    if (!horizontal && !vertical) return;

    const newData = new Uint8ClampedArray(this.data.length);

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const srcX = horizontal ? this.width - 1 - x : x;
        const srcY = vertical ? this.height - 1 - y : y;
        const srcIndex = (srcY * this.width + srcX) * 4;
        const dstIndex = (y * this.width + x) * 4;

        newData[dstIndex] = this.data[srcIndex];
        newData[dstIndex + 1] = this.data[srcIndex + 1];
        newData[dstIndex + 2] = this.data[srcIndex + 2];
        newData[dstIndex + 3] = this.data[srcIndex + 3];
      }
    }

    this.data = newData;
  }

  toImageData(): ImageData {
    return new ImageData(new Uint8ClampedArray(this.data), this.width, this.height);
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

  animationSpriteCount(): number {
    return this.workRecord.animationSpriteCount;
  }

  animationOffsetX(): number {
    return this.workRecord.animationOffsetX;
  }

  animationOffsetY(): number {
    return this.workRecord.animationOffsetY;
  }

  animationCanReverse(): boolean {
    return this.workRecord.animationCanReverse;
  }

  animationSpeedId(): number {
    return this.workRecord.animationSpeedId;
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

  async getImage(): Promise<ImageData | null> {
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

    // Create a new browser image with transparent background
    const img = new BrowserImage(this.workRecord.width, this.workRecord.height);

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

    return img.toImageData();
  }

  async fillBuffer(): Promise<Uint8Array | null> {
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
        const paddedBuffer = new Uint8Array(dataLength);
        paddedBuffer.set(buffer);
        return paddedBuffer;
      } else {
        this.setError(`Unable to read ${dataLength} bytes from file (read ${buffer.length} bytes)`);
        return null;
      }
    }

    return buffer;
  }

  loadPlainImage(img: BrowserImage, buffer: Uint8Array): void {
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

  loadIsometricImage(img: BrowserImage, buffer: Uint8Array): void {
    this.writeIsometricBase(img, buffer);
    const transparentStart = this.workRecord.uncompressedLength;
    const transparentLength = this.workRecord.length - this.workRecord.uncompressedLength;
    this.writeTransparentImage(img, buffer.slice(transparentStart), transparentLength);
  }

  loadSpriteImage(img: BrowserImage, buffer: Uint8Array): void {
    this.writeTransparentImage(img, buffer, this.workRecord.length);
  }

  loadAlphaMask(img: BrowserImage, buffer: Uint8Array): void {
    let i = 0;
    let x = 0, y = 0;
    const width = img.width;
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

  writeIsometricBase(img: BrowserImage, buffer: Uint8Array): void {
    const width = img.width;
    const height = Math.floor((width + 2) / 2); // 58 -> 30, 118 -> 60, etc
    const heightOffset = img.height - height;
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

  writeIsometricTile(img: BrowserImage, buffer: Uint8Array, offsetX: number, offsetY: number, tileWidth: number, tileHeight: number): void {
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

  writeTransparentImage(img: BrowserImage, buffer: Uint8Array, length: number): void {
    let i = 0;
    let x = 0, y = 0;
    const width = img.width;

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

  set555Pixel(img: BrowserImage, x: number, y: number, color: number): void {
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

    img.setPixelColor(x, y, r, g, b, 255);
  }

  setAlphaPixel(img: BrowserImage, x: number, y: number, color: number): void {
    // Only the first five bits of the alpha channel are used
    const alpha = ((color & 0x1f) << 3) | ((color & 0x1c) >> 2);

    // Get the current pixel color
    const current = img.getPixelColor(x, y);

    // Set new alpha but keep RGB
    img.setPixelColor(x, y, current.r, current.g, current.b, alpha);
  }
}
