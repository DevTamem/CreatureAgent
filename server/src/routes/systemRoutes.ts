import { Router, type Request, type Response, type NextFunction } from 'express';
import type { SystemMetricsService } from '../services/systemMetricsService.js';

export function createSystemRouter(systemMetricsService: SystemMetricsService): Router {
  const router = Router();

  /**
   * GET /api/system/metrics
   * Returns live CPU load, memory RSS, SQLite database size, active subagents, and server status.
   */
  router.get('/metrics', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const metrics = await systemMetricsService.getMetrics();
      res.json(metrics);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
