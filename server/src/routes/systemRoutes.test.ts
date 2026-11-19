import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SystemMetricsSchema } from '@creature/shared';
import { createServer } from '../server.js';
import { createSystemRouter } from './systemRoutes.js';

describe('System Telemetry Endpoint — GET /api/system/metrics (P18.3)', () => {
  let tempDir: string | null = null;

  afterEach(() => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('returns 200 with non-negative telemetry metrics and valid SQLite file size on disk', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creature-telemetry-test-'));
    const dbPath = path.join(tempDir, 'telemetry_office.db');
    const server = createServer({ databasePath: dbPath, port: 0 });

    try {
      const router = createSystemRouter(server.systemMetricsService);
      // Invoke through systemMetricsService and verify router handler response
      let statusCode = 200;
      let jsonBody: unknown = null;

      const reqMock = {
        method: 'GET',
        url: '/metrics'
      } as unknown as Parameters<typeof router>[0];

      const resMock = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: unknown) {
          jsonBody = payload;
          return this;
        }
      } as unknown as Parameters<typeof router>[1];

      await new Promise<void>((resolve, reject) => {
        router(reqMock, resMock, (err?: unknown) => {
          if (err) reject(err);
          else resolve();
        });
        // Wait a tick for async route handler
        setTimeout(resolve, 40);
      });

      expect(statusCode).toBe(200);
      const parsed = SystemMetricsSchema.parse(jsonBody);
      expect(parsed.cpuPercent).toBeGreaterThanOrEqual(0);
      expect(parsed.cpuPercent).toBeLessThanOrEqual(100);
      expect(parsed.memoryRssMb).toBeGreaterThan(0);
      expect(parsed.dbSizeBytes).toBeGreaterThan(0);
      expect(parsed.activeSubagents).toBe(0);
      expect(parsed.uptimeSeconds).toBeGreaterThanOrEqual(0);
      expect(['optimal', 'busy', 'warning']).toContain(parsed.status);
      expect(parsed.tableCounts).toBeDefined();
      expect(parsed.tableCounts?.desks).toBeGreaterThanOrEqual(0);

      // Verify dbSizeBytes matches actual SQLite file size on disk
      const diskStat = fs.statSync(dbPath);
      expect(parsed.dbSizeBytes).toBe(diskStat.size);
    } finally {
      await server.stop();
    }
  });

  it('tracks active subagents and table counts accurately when a mock agent process is running', async () => {
    const server = createServer({ databasePath: ':memory:', port: 0 });

    try {
      const workspaceDir = path.resolve(process.cwd(), 'workspaces', 'default');
      fs.mkdirSync(workspaceDir, { recursive: true });

      const agent = await server.agentService.createAgent({
        name: 'Rack Monitor Fox',
        role: 'SRE Subagent',
        speciesId: 'species-fox',
        appearanceId: 'default',
        profileId: 'mock',
        workspace: './workspaces/default',
        deskId: null
      });

      const beforeStart = await server.systemMetricsService.getMetrics();
      expect(beforeStart.activeSubagents).toBe(0);
      expect(beforeStart.tableCounts?.agents).toBe(1);
      expect(beforeStart.dbSizeBytes).toBeGreaterThan(0);

      await server.agentService.startAgent(agent.id, {
        mockScenario: 'welcome'
      });

      const duringRun = await server.systemMetricsService.getMetrics();
      expect(duringRun.activeSubagents).toBe(1);
      expect(['busy', 'warning']).toContain(duringRun.status);

      await server.agentService.stopAgent(agent.id);

      const afterStop = await server.systemMetricsService.getMetrics();
      expect(afterStop.activeSubagents).toBe(0);
    } finally {
      await server.stop();
    }
  });
});
