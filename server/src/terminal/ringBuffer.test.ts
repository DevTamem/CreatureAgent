import { describe, it, expect } from 'vitest';
import { BoundedOutputBuffer, sliceUtf8TailSafe } from './ringBuffer.js';

describe('BoundedOutputBuffer (P05.1)', () => {
  it('preserves chunk ordering and byte count for within-limit inputs', () => {
    const buffer = new BoundedOutputBuffer(1000);
    buffer.push('Hello ');
    buffer.push('World!\n');

    expect(buffer.getHistory()).toEqual(['Hello ', 'World!\n']);
    expect(buffer.getAll()).toBe('Hello World!\n');
    expect(buffer.getByteLength()).toBe(Buffer.byteLength('Hello World!\n', 'utf-8'));
    expect(buffer.getChunkCount()).toBe(2);
    expect(buffer.isEmpty()).toBe(false);
  });

  it('evicts oldest chunks when capacity is exceeded', () => {
    // 20 bytes capacity
    const buffer = new BoundedOutputBuffer(20);
    buffer.push('12345'); // 5 bytes (total 5)
    buffer.push('67890'); // 5 bytes (total 10)
    buffer.push('abcde'); // 5 bytes (total 15)
    buffer.push('fghij'); // 5 bytes (total 20)

    expect(buffer.getAll()).toBe('1234567890abcdefghij');
    expect(buffer.getByteLength()).toBe(20);

    // Push 5 more bytes: 'klmno' -> pushes total to 25 > 20 -> evicts '12345'
    buffer.push('klmno');
    expect(buffer.getHistory()).toEqual(['67890', 'abcde', 'fghij', 'klmno']);
    expect(buffer.getAll()).toBe('67890abcdefghijklmno');
    expect(buffer.getByteLength()).toBe(20);

    // Push 12 bytes: evicts '67890' (leaves 15), then evicts 'abcde' (leaves 10), then adds 12 -> 22 > 20 -> evicts 'fghij' (leaves 5), then adds 12 -> 17 <= 20
    buffer.push('123456789012');
    expect(buffer.getAll()).toBe('klmno123456789012');
    expect(buffer.getByteLength()).toBe(17);
  });

  it('safely truncates a single chunk that exceeds the entire buffer capacity', () => {
    const buffer = new BoundedOutputBuffer(10);
    buffer.push('pre-existing data');
    // Push 26-byte string into 10-byte buffer
    buffer.push('abcdefghijklmnopqrstuvwxyz');

    expect(buffer.getChunkCount()).toBe(1);
    expect(buffer.getByteLength()).toBeLessThanOrEqual(10);
    // Should keep tail: 'qrstuvwxyz'
    expect(buffer.getAll()).toBe('qrstuvwxyz');
    expect(buffer.getByteLength()).toBe(10);
  });

  it('accurately accounts for multibyte UTF-8 characters (emojis, CJK)', () => {
    // Fox emoji 🦊 is 4 bytes in UTF-8
    const emoji = '🦊';
    expect(Buffer.byteLength(emoji, 'utf-8')).toBe(4);
    expect(emoji.length).toBe(2); // UTF-16 code units

    const buffer = new BoundedOutputBuffer(10);
    buffer.push(emoji); // 4 bytes
    buffer.push(emoji); // 8 bytes
    expect(buffer.getByteLength()).toBe(8);

    // Pushing a 3rd emoji would be 12 bytes > 10 bytes -> evicts 1st emoji -> 8 bytes
    buffer.push(emoji);
    expect(buffer.getByteLength()).toBe(8);
    expect(buffer.getHistory()).toEqual([emoji, emoji]);
  });

  it('safely truncates multibyte UTF-8 without corrupting code units or continuation bytes', () => {
    // Slicing 🦊 (4 bytes: F0 9F A6 8A) with maxBytes=3 should not split the emoji in half
    const text = 'abc🦊';
    // 'abc' is 3 bytes, 🦊 is 4 bytes, total 7 bytes
    const sliced = sliceUtf8TailSafe(text, 4); // Needs to keep <= 4 bytes. 🦊 is 4 bytes, so should keep 🦊
    expect(Buffer.byteLength(sliced, 'utf-8')).toBeLessThanOrEqual(4);
    expect(sliced).toBe('🦊');

    const sliced2 = sliceUtf8TailSafe(text, 3); // Needs to keep <= 3 bytes. Slicing inside 🦊 would be invalid, so drops 🦊
    expect(Buffer.byteLength(sliced2, 'utf-8')).toBeLessThanOrEqual(3);
    // When start lands inside 🦊 continuation bytes, it advances past them
    expect(sliced2).toBe('');

    // Chinese characters (3 bytes each)
    const cjk = '你好世界'; // 12 bytes
    const slicedCjk = sliceUtf8TailSafe(cjk, 7); // <= 7 bytes -> should keep last 2 chars '世界' (6 bytes)
    expect(Buffer.byteLength(slicedCjk, 'utf-8')).toBeLessThanOrEqual(7);
    expect(slicedCjk).toBe('世界');
  });

  it('handles empty chunks and clear correctly', () => {
    const buffer = new BoundedOutputBuffer(50);
    buffer.push('');
    expect(buffer.getByteLength()).toBe(0);
    expect(buffer.isEmpty()).toBe(true);

    buffer.push('test');
    expect(buffer.isEmpty()).toBe(false);
    buffer.clear();
    expect(buffer.isEmpty()).toBe(true);
    expect(buffer.getByteLength()).toBe(0);
    expect(buffer.getHistory()).toEqual([]);
  });
});
