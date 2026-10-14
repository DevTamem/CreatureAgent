import { Router } from 'express';
import type { ConfigService } from '../services/configService.js';

export function createConfigRouter(configService: ConfigService): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const publicConfig = await configService.getPublicConfig();
      res.json(publicConfig);
    } catch (err) {
      next(err);
    }
  });

  router.put('/', async (req, res, next) => {
    try {
      const updated = await configService.updateConfig(req.body);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

