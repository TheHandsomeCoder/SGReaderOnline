/**
 * BinaryReader - Helper class for reading binary data from an ArrayBuffer
 * Browser-compatible version using DataView
 */
export class BinaryReader {
  private view: DataView;
  private position: number;
  private buffer: Uint8Array;

  constructor(buffer: ArrayBuffer | Uint8Array) {
    if (buffer instanceof Uint8Array) {
      this.buffer = buffer;
      this.view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    } else {
      this.buffer = new Uint8Array(buffer);
      this.view = new DataView(buffer);
    }
    this.position = 0;
  }

  readUInt32LE(): number {
    const value = this.view.getUint32(this.position, true);
    this.position += 4;
    return value;
  }

  readInt32LE(): number {
    const value = this.view.getInt32(this.position, true);
    this.position += 4;
    return value;
  }

  readUInt16LE(): number {
    const value = this.view.getUint16(this.position, true);
    this.position += 2;
    return value;
  }

  readInt16LE(): number {
    const value = this.view.getInt16(this.position, true);
    this.position += 2;
    return value;
  }

  readUInt8(): number {
    const value = this.view.getUint8(this.position);
    this.position += 1;
    return value;
  }

  readBytes(length: number): Uint8Array {
    const bytes = this.buffer.slice(this.position, this.position + length);
    this.position += length;
    return bytes;
  }

  readString(length: number): string {
    const bytes = this.readBytes(length);
    // Find null terminator
    let endIndex = bytes.indexOf(0);
    if (endIndex === -1) endIndex = length;
    // Convert to string using TextDecoder for better browser support
    const decoder = new TextDecoder('ascii');
    return decoder.decode(bytes.slice(0, endIndex));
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
