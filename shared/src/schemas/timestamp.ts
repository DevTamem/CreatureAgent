import { z } from 'zod';

export const IsoDateTimeSchema = z
  .string()
  .datetime({ message: 'Must be a valid ISO 8601 date-time string' });

export const TimestampMsSchema = z
  .number()
  .int('Timestamp must be an integer')
  .nonnegative('Timestamp must be non-negative');

export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;
export type TimestampMs = z.infer<typeof TimestampMsSchema>;

