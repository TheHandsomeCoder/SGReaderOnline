/**
 * BinaryReader - Helper class for reading binary data from a Buffer
 * Similar to Qt's QDataStream but for Node.js
 */
export class BinaryReader {
  private buffer: Buffer;
  private position: number;

  constructor(buffer: Buffer) {
    this.buffer = buffer;
    this.position = 0;
  }

  readUInt32LE(): number {
    const value = this.buffer.readUInt32LE(this.position);
    this.position += 4;
    return value;
  }

  readInt32LE(): number {
    const value = this.buffer.readInt32LE(this.position);
    this.position += 4;
    return value;
  }

  readUInt16LE(): number {
    const value = this.buffer.readUInt16LE(this.position);
    this.position += 2;
    return value;
  }

  readInt16LE(): number {
    const value = this.buffer.readInt16LE(this.position);
    this.position += 2;
    return value;
  }

  readUInt8(): number {
    const value = this.buffer.readUInt8(this.position);
    this.position += 1;
    return value;
  }

  readBytes(length: number): Buffer {
    const bytes = this.buffer.slice(this.position, this.position + length);
    this.position += length;
    return bytes;
  }

  readString(length: number): string {
    const bytes = this.readBytes(length);
    // Find null terminator
    let endIndex = bytes.indexOf(0);
    if (endIndex === -1) endIndex = length;
    return bytes.slice(0, endIndex).toString('ascii');
  }

  skip(bytes: number): void {
    this.position += bytes;
  }

  seek(position: number): void {
    this.position = position;
  }

  get offset(): number {
    return this.position;
  }
}
