import { z } from 'zod';

export const SystemMetricsStatusSchema = z.enum(['optimal', 'busy', 'warning']);
export type SystemMetricsStatus = z.infer<typeof SystemMetricsStatusSchema>;

export const SystemTableCountsSchema = z
  .object({
    agents: z.number().int().nonnegative(),
    tasks: z.number().int().nonnegative(),
    attempts: z.number().int().nonnegative(),
    desks: z.number().int().nonnegative(),
    repositories: z.number().int().nonnegative()
  })
  .strict();
export type SystemTableCounts = z.infer<typeof SystemTableCountsSchema>;

export const SystemMetricsSchema = z
  .object({
    cpuPercent: z.number().nonnegative(),
    memoryRssMb: z.number().nonnegative(),
    dbSizeBytes: z.number().int().nonnegative(),
    activeSubagents: z.number().int().nonnegative(),
    uptimeSeconds: z.number().nonnegative(),
    status: SystemMetricsStatusSchema,
    tableCounts: SystemTableCountsSchema.optional()
  })
  .strict();

export type SystemMetrics = z.infer<typeof SystemMetricsSchema>;
