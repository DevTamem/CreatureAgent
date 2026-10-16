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
      const { taskId, sessionId } = req.body ?? {};
      const started = await agentService.startAgent(id, { taskId, sessionId });
      res.json(started);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/stop - Stop an agent process
  router.post('/:id/stop', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const { exitCode, signal } = req.body ?? {};
      const stopped = await agentService.stopAgent(id, { exitCode, signal });
      res.json(stopped);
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

