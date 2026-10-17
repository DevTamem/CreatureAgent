import { Router, type Request, type Response, type NextFunction } from 'express';
import type { AgentService } from '../services/agentService.js';
import { AgentNotFoundError } from '../domain/errors.js';

function getAgentId(req: Request): string {
  const { id } = req.params;
  return Array.isArray(id) ? id[0] : id;
}

export function createAgentRouter(agentService: AgentService): Router {
  const router = Router();

  // GET /api/agents - List all agents
  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const includeArchived = req.query.includeArchived === 'true';
      const agents = await agentService.listAgents({ includeArchived });
      res.json(agents);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents - Create a new agent
  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const created = await agentService.createAgent(req.body);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/agents/:id - Get agent by ID
  router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const agent = await agentService.getAgent(id);
      if (!agent) {
        throw new AgentNotFoundError(id);
      }
      res.json(agent);
    } catch (err) {
      next(err);
    }
  });

  // PATCH /api/agents/:id - Update agent configuration
  router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const updated = await agentService.updateAgent(id, req.body);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/archive - Archive an agent
  router.post('/:id/archive', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const archived = await agentService.archiveAgent(id);
      res.json(archived);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/start - Start an agent process
  router.post('/:id/start', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const started = await agentService.startAgent(id, req.body);
      res.json(started);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/stop - Stop an agent process
  router.post('/:id/stop', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const stopped = await agentService.stopAgent(id, req.body);
      res.json(stopped);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/stdin & /api/agents/:id/input - Send input to running agent process
  const stdinHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const data = typeof req.body?.data === 'string' ? req.body.data : undefined;
      if (data === undefined) {
        res.status(400).json({
          code: 'VALIDATION_ERROR',
          message: "Field 'data' must be a string",
          requestId: req.requestId
        });
        return;
      }
      await agentService.writeInput(id, data);
      res.json({ success: true, agentId: id });
    } catch (err) {
      next(err);
    }
  };

  router.post('/:id/stdin', stdinHandler);
  router.post('/:id/input', stdinHandler);

  // POST /api/agents/:id/resize - Resize running agent process terminal
  router.post('/:id/resize', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const cols = Number(req.body?.cols ?? 80);
      const rows = Number(req.body?.rows ?? 24);
      if (isNaN(cols) || isNaN(rows) || cols < 1 || rows < 1) {
        res.status(400).json({
          code: 'VALIDATION_ERROR',
          message: "'cols' and 'rows' must be positive numbers",
          requestId: req.requestId
        });
        return;
      }
      await agentService.resizeProcess(id, cols, rows);
      res.json({ success: true, agentId: id, cols, rows });
    } catch (err) {
      next(err);
    }
  });

  // DELETE /api/agents/:id - Archive or delete an agent
  router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const archived = await agentService.archiveAgent(id);
      res.json(archived);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

