import { BinaryReader } from './BinaryReader.browser';
import { SGImage } from './SGImage.browser';

class SGBitmapRecord {
  filename: string;
  comment: string;
  width: number;
  height: number;
  numImages: number;
  startIndex: number;
  endIndex: number;

  constructor(reader: BinaryReader) {
    this.filename = reader.readString(65);
    this.comment = reader.readString(51);
    this.width = reader.readUInt32LE();
    this.height = reader.readUInt32LE();
    this.numImages = reader.readUInt32LE();
    this.startIndex = reader.readUInt32LE();
    this.endIndex = reader.readUInt32LE();
    reader.skip(64); // Skip remaining bytes
  }
}

// Global file registry for browser environment
export class FileRegistry {
  private static files: Map<string, ArrayBuffer> = new Map();

  static register(filename: string, buffer: ArrayBuffer) {
    // Normalize filename to lowercase for case-insensitive lookup
    const normalizedName = filename.toLowerCase();
    this.files.set(normalizedName, buffer);
  }

  static get(filename: string): ArrayBuffer | null {
    const normalizedName = filename.toLowerCase();
    return this.files.get(normalizedName) || null;
  }

  static findByBasename(basename: string): ArrayBuffer | null {
    const normalizedBasename = basename.toLowerCase();
    for (const [filename, buffer] of this.files.entries()) {
      const lastSlash = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
      const name = lastSlash >= 0 ? filename.substring(lastSlash + 1) : filename;
      if (name === normalizedBasename) {
        return buffer;
      }
    }
    return null;
  }

  static clear() {
    this.files.clear();
  }
}

export class SGBitmap {
  static RECORD_SIZE = 200;

  bitmapId: number;
  sgFilename: string;
  record: SGBitmapRecord;
  images: SGImage[];
  file: string | null;
  fileBuffer: Uint8Array | null;
  isExtern: number;

  constructor(id: number, sgFilename: string, reader: BinaryReader) {
    this.bitmapId = id;
    this.sgFilename = sgFilename;
    this.record = new SGBitmapRecord(reader);
    this.images = [];
    this.file = null;
    this.fileBuffer = null;
    this.isExtern = 0;
  }

  imageCount(): number {
    return this.images.length;
  }

  description(): string {
    return `${this.record.filename} (${this.images.length})`;
  }

  bitmapName(): string {
    return this.record.filename.replace(/\.bmp$/i, '');
  }

  addImage(image: SGImage): void {
    this.images.push(image);
  }

  image(id: number): SGImage | null {
    if (id < 0 || id >= this.images.length) {
      return null;
    }
    return this.images[id];
  }

  async getImage(id: number): Promise<any> {
    if (id < 0 || id >= this.images.length) {
      console.log('Id out of range');
      return null;
    }
    return await this.images[id].getImage();
  }

  errorMessage(id: number): string {
    if (id < 0 || id >= this.images.length) {
      return '';
    }
    return this.images[id].errorMessage();
  }

  async openFile(isExtern: number): Promise<Uint8Array | null> {
    // If we already have the file loaded and it's the same type, return it
    if (this.fileBuffer && this.isExtern === isExtern) {
      return this.fileBuffer;
    }

    this.isExtern = isExtern;
    const buffer = this.find555File(isExtern);

    if (!buffer) {
      return null;
    }

    this.fileBuffer = new Uint8Array(buffer);
    return this.fileBuffer;
  }

  find555File(isExtern: number): ArrayBuffer | null {
    // Determine the basename
    let basename: string;
    if (isExtern) {
      basename = this.record.filename;
    } else {
      // Extract basename from sgFilename
      const lastSlash = Math.max(this.sgFilename.lastIndexOf('/'), this.sgFilename.lastIndexOf('\\'));
      basename = lastSlash >= 0 ? this.sgFilename.substring(lastSlash + 1) : this.sgFilename;
    }

    // Change extension to .555
    const extIndex = basename.lastIndexOf('.');
    if (extIndex !== -1) {
      basename = basename.substring(0, extIndex) + '.555';
    }

    // Try to find the file in the registry
    return FileRegistry.findByBasename(basename);
  }
}
