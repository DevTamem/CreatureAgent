import os from 'node:os';
import fs from 'node:fs';
import {
  SystemMetricsSchema,
  type SystemMetrics,
  type SystemMetricsStatus,
  type SystemTableCounts
} from '@creature/shared';
import type { DatabaseManager } from '../db/connection.js';
import type { ProcessManager } from '../process/processManager.js';
import type { AgentService } from './agentService.js';

export interface SystemMetricsServiceOptions {
  dbManager: DatabaseManager;
  processManager?: ProcessManager;
  agentService?: AgentService;
}

export class SystemMetricsService {
  private readonly dbManager: DatabaseManager;
  private readonly processManager?: ProcessManager;
  private readonly agentService?: AgentService;
  private lastCpuUsage = process.cpuUsage();
  private lastCpuTimeMs = Date.now();

  constructor(options: SystemMetricsServiceOptions) {
    this.dbManager = options.dbManager;
    this.processManager = options.processManager;
    this.agentService = options.agentService;
  }

  public async getMetrics(): Promise<SystemMetrics> {
    const cpuPercent = this.computeCpuPercent();
    const memoryRssMb = this.computeMemoryRssMb();
    const dbSizeBytes = this.computeDbSizeBytes();
    const activeSubagents = await this.computeActiveSubagents();
    const uptimeSeconds = Math.max(0, Math.round(process.uptime() * 100) / 100);
    const tableCounts = this.computeTableCounts();
    const status = this.deriveStatus(cpuPercent, activeSubagents);

    return SystemMetricsSchema.parse({
      cpuPercent,
      memoryRssMb,
      dbSizeBytes,
      activeSubagents,
      uptimeSeconds,
      status,
      ...(tableCounts ? { tableCounts } : {})
    });
  }

  private computeCpuPercent(): number {
    const cpuCount = Math.max(1, os.cpus()?.length || 1);
    const load1m = os.loadavg()[0] ?? 0;

    if (load1m > 0) {
      const pct = (load1m / cpuCount) * 100;
      return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
    }

    // Fallback for platforms (like Windows) where os.loadavg() returns [0, 0, 0]:
    // measure process CPU delta over elapsed wall-clock time.
    const nowMs = Date.now();
    const elapsedMs = Math.max(1, nowMs - this.lastCpuTimeMs);
    const cpuDelta = process.cpuUsage(this.lastCpuUsage);
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTimeMs = nowMs;

    const totalCpuMicros = cpuDelta.user + cpuDelta.system;
    const elapsedMicros = elapsedMs * 1000 * cpuCount;
    const pct = (totalCpuMicros / Math.max(1, elapsedMicros)) * 100;
    return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
  }

  private computeMemoryRssMb(): number {
    const rssBytes = process.memoryUsage().rss;
    return Math.max(0, Math.round((rssBytes / (1024 * 1024)) * 100) / 100);
  }

  private computeDbSizeBytes(): number {
    const dbPath = this.dbManager.dbPath;
    if (dbPath && dbPath !== ':memory:') {
      try {
        const stat = fs.statSync(dbPath);
        if (stat.size > 0) {
          return stat.size;
        }
      } catch {
        // Fallback to SQLite page stats below
      }
    }

    if (this.dbManager.isOpen) {
      try {
        const db = this.dbManager.getDb();
        const pageCount = Number(db.pragma('page_count', { simple: true }) ?? 0);
        const pageSize = Number(db.pragma('page_size', { simple: true }) ?? 4096);
        const computed = pageCount * pageSize;
        if (Number.isFinite(computed) && computed >= 0) {
          return Math.floor(computed);
        }
      } catch {
        return 0;
      }
    }

    return 0;
  }

  private async computeActiveSubagents(): Promise<number> {
    const processCount = this.processManager ? this.processManager.getActiveCount() : 0;
    if (!this.agentService) {
      return Math.max(0, processCount);
    }
    try {
      const agents = await this.agentService.listAgents({ includeArchived: false });
      const runningAgents = agents.filter(
        (a) =>
          a.status === 'running' ||
          a.status === 'waiting' ||
          a.processStatus === 'running' ||
          a.processStatus === 'starting'
      ).length;
      return Math.max(0, processCount, runningAgents);
    } catch {
      return Math.max(0, processCount);
    }
  }

  private computeTableCounts(): SystemTableCounts | undefined {
    if (!this.dbManager.isOpen) return undefined;
    try {
      const db = this.dbManager.getDb();
      const countTable = (table: string): number => {
        const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as
          | { count?: number }
          | undefined;
        return Math.max(0, Number(row?.count ?? 0));
      };
      return {
        agents: countTable('agents'),
        tasks: countTable('tasks'),
        attempts: countTable('attempts'),
        desks: countTable('desks'),
        repositories: countTable('repositories')
      };
    } catch {
      return undefined;
    }
  }

  private deriveStatus(cpuPercent: number, activeSubagents: number): SystemMetricsStatus {
    if (cpuPercent >= 85) {
      return 'warning';
    }
    if (cpuPercent >= 45 || activeSubagents > 0) {
      return 'busy';
    }
    return 'optimal';
  }
}
