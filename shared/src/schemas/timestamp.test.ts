import { describe, it, expect } from 'vitest';
import { IsoDateTimeSchema, TimestampMsSchema } from './timestamp.js';

describe('Timestamp Schemas', () => {
  it('accepts valid ISO 8601 strings', () => {
    const valid = '2026-10-14T15:00:00.000Z';
    expect(IsoDateTimeSchema.parse(valid)).toBe(valid);
  });

  it('rejects invalid date strings', () => {
    expect(() => IsoDateTimeSchema.parse('not-a-date')).toThrow();
    expect(() => IsoDateTimeSchema.parse('2026-99-99')).toThrow();
    expect(() => IsoDateTimeSchema.parse('')).toThrow();
  });

  it('accepts valid millisecond timestamps', () => {
    expect(TimestampMsSchema.parse(0)).toBe(0);
    expect(TimestampMsSchema.parse(1728918000000)).toBe(1728918000000);
  });

  it('rejects negative numbers and floating point numbers for millisecond timestamp', () => {
    expect(() => TimestampMsSchema.parse(-1)).toThrow();
    expect(() => TimestampMsSchema.parse(123.456)).toThrow();
    expect(() => TimestampMsSchema.parse(NaN)).toThrow();
  });
});

