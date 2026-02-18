import { BinaryReader } from './BinaryReader.browser';
import { SGBitmap } from './SGBitmap.browser';
import { SGImage } from './SGImage.browser';

const SG_HEADER_SIZE = 680;

class SGHeader {
  sgFilesize: number;
  version: number;
  unknown1: number;
  maxImageRecords: number;
  numImageRecords: number;
  numBitmapRecords: number;
  numBitmapRecordsWithoutSystem: number;
  totalFilesize: number;
  filesize555: number;
  filesizeExternal: number;

  constructor(reader: BinaryReader) {
    this.sgFilesize = reader.readUInt32LE();
    this.version = reader.readUInt32LE();
    this.unknown1 = reader.readUInt32LE();
    this.maxImageRecords = reader.readInt32LE();
    this.numImageRecords = reader.readInt32LE();
    this.numBitmapRecords = reader.readInt32LE();
    this.numBitmapRecordsWithoutSystem = reader.readInt32LE();
    this.totalFilesize = reader.readUInt32LE();
    this.filesize555 = reader.readUInt32LE();
    this.filesizeExternal = reader.readUInt32LE();

    // Seek to end of header
    reader.seek(SG_HEADER_SIZE);
  }
}

export class SGFile {
  filename: string;
  basefilename: string;
  header: SGHeader | null;
  bitmaps: SGBitmap[];
  images: SGImage[];
  private fileSize: number;

  constructor(filename: string, fileSize: number = 0) {
    this.filename = filename;
    // Extract basename without extension
    const lastSlash = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
    const name = lastSlash >= 0 ? filename.substring(lastSlash + 1) : filename;
    const lastDot = name.lastIndexOf('.');
    this.basefilename = lastDot >= 0 ? name.substring(0, lastDot) : name;
    this.header = null;
    this.bitmaps = [];
    this.images = [];
    this.fileSize = fileSize;
  }

  async load(buffer: ArrayBuffer): Promise<boolean> {
    this.fileSize = buffer.byteLength;
    const reader = new BinaryReader(buffer);

    this.header = new SGHeader(reader);

    if (!this.checkVersion()) {
      throw new Error('Invalid SG file version or filesize');
    }

    console.log(`Read header, num bitmaps = ${this.header.numBitmapRecords}, num images = ${this.header.numImageRecords}`);

    this.loadBitmaps(reader);

    reader.seek(SG_HEADER_SIZE + this.maxBitmapRecords() * SGBitmap.RECORD_SIZE);

    this.loadImages(reader, this.header.version >= 0xd6);

    // Remove unused bitmaps if only the first is in use
    if (this.bitmaps.length > 1 && this.images.length === this.bitmaps[0].imageCount()) {
      console.log(`SG file has ${this.bitmaps.length} bitmaps but only the first is in use`);
      this.bitmaps = [this.bitmaps[0]];
    }

    return true;
  }

  loadBitmaps(reader: BinaryReader): void {
    if (!this.header) {
      throw new Error('Header not loaded');
    }

    for (let i = 0; i < this.header.numBitmapRecords; i++) {
      const bitmap = new SGBitmap(i, this.filename, reader);
      this.bitmaps.push(bitmap);
    }
  }

  loadImages(reader: BinaryReader, includeAlpha: boolean): void {
    if (!this.header) {
      throw new Error('Header not loaded');
    }

    // The first one is a dummy/null record - read and discard
    new SGImage(0, reader, includeAlpha);

    for (let i = 0; i < this.header.numImageRecords; i++) {
      const image = new SGImage(i + 1, reader, includeAlpha);
      const invertOffset = image.invertOffset();

      if (invertOffset < 0 && (i + invertOffset) >= 0) {
        image.setInvertImage(this.images[i + invertOffset]);
      }

      const bitmapId = image.bitmapId();
      if (bitmapId >= 0 && bitmapId < this.bitmaps.length) {
        this.bitmaps[bitmapId].addImage(image);
        image.setParent(this.bitmaps[bitmapId]);
      } else {
        console.log(`Image ${i} has no parent: ${bitmapId}`);
      }

      this.images.push(image);
    }
  }

  checkVersion(): boolean {
    if (!this.header) {
      return false;
    }

    if (this.header.version === 0xcf || this.header.version === 0xd3) {
      // SG2 file
      if (this.header.sgFilesize === 74480 || this.header.sgFilesize === 522680) {
        return true;
      }
    } else if (this.header.version === 0xd5 || this.header.version === 0xd6) {
      // SG3 file
      if (this.header.sgFilesize === 74480 || this.fileSize === this.header.sgFilesize) {
        return true;
      }
    }

    return false;
  }

  maxBitmapRecords(): number {
    if (!this.header) {
      throw new Error('Header not loaded');
    }

    if (this.header.version === 0xcf) {
      return 50; // C3 demo SG2
    } else if (this.header.version === 0xd3) {
      return 100; // SG2
    } else {
      return 200; // SG3
    }
  }

  bitmapCount(): number {
    return this.bitmaps.length;
  }

  totalImageCount(): number {
    return this.images.length;
  }

  imageCount(bitmapId: number): number {
    if (bitmapId < 0 || bitmapId >= this.bitmaps.length) {
      return -1;
    }
    return this.bitmaps[bitmapId].imageCount();
  }

  basename(): string {
    return this.basefilename;
  }

  image(bitmapId: number, imageId?: number | null): SGImage | null {
    if (imageId === null || imageId === undefined) {
      // Single parameter - use as global image ID
      const globalImageId = bitmapId;
      if (globalImageId < 0 || globalImageId >= this.images.length) {
        return null;
      }
      return this.images[globalImageId];
    } else {
      // Two parameters - bitmap and image ID
      if (bitmapId < 0 || bitmapId >= this.bitmaps.length ||
          imageId < 0 || imageId >= this.bitmaps[bitmapId].imageCount()) {
        return null;
      }
      return this.bitmaps[bitmapId].image(imageId);
    }
  }

  async getImage(bitmapId: number, imageId?: number | null): Promise<any> {
    const img = this.image(bitmapId, imageId);
    if (!img) {
      console.log('Id out of range');
      return null;
    }
    return await img.getImage();
  }

  getBitmap(bitmapId: number): SGBitmap | null {
    if (bitmapId < 0 || bitmapId >= this.bitmaps.length) {
      return null;
    }
    return this.bitmaps[bitmapId];
  }

  getBitmapDescription(bitmapId: number): string {
    if (bitmapId < 0 || bitmapId >= this.bitmaps.length) {
      return '';
    }
    return this.bitmaps[bitmapId].description();
  }

  errorMessage(bitmapId: number, imageId?: number | null): string {
    if (imageId === null || imageId === undefined) {
      const globalImageId = bitmapId;
      if (globalImageId < 0 || globalImageId >= this.images.length) {
        return '';
      }
      return this.images[globalImageId].errorMessage();
    } else {
      if (bitmapId < 0 || bitmapId >= this.bitmaps.length ||
          imageId < 0 || imageId >= this.bitmaps[bitmapId].imageCount()) {
        return '';
      }
      return this.bitmaps[bitmapId].errorMessage(imageId);
    }
  }
}
