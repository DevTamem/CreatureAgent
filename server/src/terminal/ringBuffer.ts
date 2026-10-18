/**
 * Multibyte-safe tail slice for UTF-8 encoded text.
 * Ensures the start of the returned slice aligns with a valid UTF-8 character boundary
 * (never beginning on a continuation byte: 10xxxxxx / 0x80-0xBF).
 */
export function sliceUtf8TailSafe(text: string, maxBytes: number): string {
  if (maxBytes <= 0) return '';
  const buf = Buffer.from(text, 'utf-8');
  if (buf.length <= maxBytes) return text;

  let start = buf.length - maxBytes;
  // Continuation bytes in UTF-8 have binary prefix 10xxxxxx (0x80 to 0xBF)
  while (start < buf.length && (buf[start] & 0xc0) === 0x80) {
    start++;
  }

  if (start >= buf.length) {
    return '';
  }

  return buf.subarray(start).toString('utf-8');
}

/**
 * Splits a string into UTF-8 safe chunks of at most maxBytes.
 * Never splits in the middle of a multibyte UTF-8 character sequence.
 */
export function chunkString(str: string, maxBytes: number = 4096): string[] {
  if (Buffer.byteLength(str, 'utf-8') <= maxBytes) {
    return [str];
  }

  const chunks: string[] = [];
  const buf = Buffer.from(str, 'utf-8');
  let offset = 0;

  while (offset < buf.length) {
    let end = Math.min(offset + maxBytes, buf.length);
    if (end < buf.length) {
      while (end > offset && (buf[end] & 0xc0) === 0x80) {
        end--;
      }
    }
    chunks.push(buf.subarray(offset, end).toString('utf-8'));
    offset = end;
  }

  return chunks;
}

export interface RingBufferOptions {
  maxBytes?: number;
}

export const DEFAULT_RING_BUFFER_MAX_BYTES = 256 * 1024; // 256 KB

/**
 * Ordered Ring Buffer for bounded terminal output.
 * Preserves FIFO chunk ordering, enforces byte-level memory limits,
 * evicts oldest output when full, and safely handles multibyte UTF-8 characters.
 */
export class BoundedOutputBuffer {
  private readonly maxBytes: number;
  private readonly chunks: string[] = [];
  private readonly chunkBytes: number[] = [];
  private totalBytes = 0;

  constructor(options?: RingBufferOptions | number) {
    if (typeof options === 'number') {
      this.maxBytes = options > 0 ? options : DEFAULT_RING_BUFFER_MAX_BYTES;
    } else {
      this.maxBytes =
        options?.maxBytes && options.maxBytes > 0
          ? options.maxBytes
          : DEFAULT_RING_BUFFER_MAX_BYTES;
    }
  }

  public push(chunk: string): void {
    if (!chunk || chunk.length === 0) return;

    const chunkByteLen = Buffer.byteLength(chunk, 'utf-8');

    // Case 1: The incoming chunk itself exceeds the entire buffer capacity
    if (chunkByteLen >= this.maxBytes) {
      this.clear();
      const safeTail = sliceUtf8TailSafe(chunk, this.maxBytes);
      if (safeTail.length > 0) {
        const safeByteLen = Buffer.byteLength(safeTail, 'utf-8');
        this.chunks.push(safeTail);
        this.chunkBytes.push(safeByteLen);
        this.totalBytes = safeByteLen;
      }
      return;
    }

    // Case 2: Evict oldest chunks until there is sufficient room
    while (this.chunks.length > 0 && this.totalBytes + chunkByteLen > this.maxBytes) {
      const removedBytes = this.chunkBytes.shift() ?? 0;
      this.chunks.shift();
      this.totalBytes -= removedBytes;
    }

    this.chunks.push(chunk);
    this.chunkBytes.push(chunkByteLen);
    this.totalBytes += chunkByteLen;
  }

  public getHistory(): string[] {
    return [...this.chunks];
  }

  public getAll(): string {
    return this.chunks.join('');
  }

  public getByteLength(): number {
    return this.totalBytes;
  }

  public getMaxBytes(): number {
    return this.maxBytes;
  }

  public getChunkCount(): number {
    return this.chunks.length;
  }

  public clear(): void {
    this.chunks.length = 0;
    this.chunkBytes.length = 0;
    this.totalBytes = 0;
  }

  public isEmpty(): boolean {
    return this.chunks.length === 0;
  }
}

