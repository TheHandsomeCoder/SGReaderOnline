import { readFile, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { BinaryReader } from './BinaryReader.js';
import { SGImage } from './SGImage.js';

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

export class SGBitmap {
  static RECORD_SIZE = 200;

  bitmapId: number;
  sgFilename: string;
  record: SGBitmapRecord;
  images: SGImage[];
  file: string | null;
  fileBuffer: Buffer | null;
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

  async openFile(isExtern: number): Promise<Buffer | null> {
    // If we already have the file loaded and it's the same type, return it
    if (this.fileBuffer && this.isExtern === isExtern) {
      return this.fileBuffer;
    }

    this.isExtern = isExtern;
    const filename = await this.find555File(isExtern);

    if (!filename) {
      return null;
    }

    this.fileBuffer = await readFile(filename);
    return this.fileBuffer;
  }

  async find555File(isExtern: number): Promise<string | null> {
    const sgPath = path.dirname(this.sgFilename);

    // Fetch basename of the file
    let basename: string;
    if (isExtern) {
      basename = this.record.filename;
    } else {
      basename = path.basename(this.sgFilename);
    }

    // Change the extension to .555
    const extIndex = basename.lastIndexOf('.');
    if (extIndex !== -1) {
      basename = basename.substring(0, extIndex) + '.555';
    }

    // Try to find the file (case-insensitive)
    let foundPath = await this.findFilenameCaseInsensitive(sgPath, basename);
    if (foundPath) {
      return foundPath;
    }

    // Try in the 555 subdirectory
    const subdir555 = path.join(sgPath, '555');
    if (existsSync(subdir555)) {
      foundPath = await this.findFilenameCaseInsensitive(subdir555, basename);
      if (foundPath) {
        return foundPath;
      }
    }

    return null;
  }

  async findFilenameCaseInsensitive(directory: string, filename: string): Promise<string | null> {
    try {
      const files = await readdir(directory);
      const lowerFilename = filename.toLowerCase();

      for (const file of files) {
        if (file.toLowerCase() === lowerFilename) {
          return path.join(directory, file);
        }
      }
    } catch (err) {
      // Directory doesn't exist or can't be read
    }

    return null;
  }
}
