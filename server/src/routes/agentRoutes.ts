import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { ArchiveAgentSchema, CreatureWearablesSchema, WaitingReasonSchema } from '@creature/shared';
import type { AgentService } from '../services/agentService.js';
import { AgentNotFoundError } from '../domain/errors.js';

const MockScenarioSchema = z.enum([
  'default',
  'welcome',
  'controlled_output',
  'input_echo',
  'needs_input',
  'success',
  'nonzero_exit',
  'startup_failure',
  'crash'
]);

const StartAgentRequestSchema = z
  .object({
    taskId: z.string().min(1).max(64).optional(),
    sessionId: z.string().min(1).max(128).optional(),
    cols: z.number().int().min(1).max(500).optional(),
    rows: z.number().int().min(1).max(500).optional(),
    prompt: z.string().max(100000).optional(),
    mode: z.enum(['auto', 'plan', 'accept-edits']).optional(),
    model: z.string().max(128).optional(),
    effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional(),
    mockScenario: MockScenarioSchema.optional(),
    mockOptions: z
      .object({
        scenario: MockScenarioSchema.optional(),
        welcomeMessage: z.string().max(10000).optional(),
        outputChunks: z.array(z.string().max(65536)).max(100).optional(),
        chunkIntervalMs: z.number().int().min(0).max(60000).optional(),
        exitCode: z.number().int().optional(),
        signal: z.string().max(32).optional(),
        waitingReason: WaitingReasonSchema.optional(),
        promptMessage: z.string().max(4096).optional(),
        startupErrorMessage: z.string().max(2048).optional(),
        simulateHang: z.boolean().optional()
      })
      .strict()
      .optional()
  })
  .strict();

const StopAgentRequestSchema = z
  .object({
    exitCode: z.number().int().optional(),
    signal: z.string().max(32).optional(),
    force: z.boolean().optional(),
    timeoutMs: z.number().int().min(10).max(60000).optional()
  })
  .strict();

const AgentStdinRequestSchema = z
  .object({
    data: z.string().max(4096, 'Terminal input exceeds maximum chunk length (4096)')
  })
  .strict();

const AgentResizeRequestSchema = z
  .object({
    cols: z.number().int().min(1).max(500).default(80),
    rows: z.number().int().min(1).max(500).default(24)
  })
  .strict();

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

  // PATCH /api/agents/:id/wearables - Update agent wearables (P21.1)
  router.patch('/:id/wearables', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const validated = CreatureWearablesSchema.parse(req.body);
      const updated = await agentService.updateWearables(id, validated);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/archive - Archive an agent
  router.post('/:id/archive', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const validated = ArchiveAgentSchema.parse(req.body ?? {});
      const archived = await agentService.archiveAgent(id, validated);
      res.json(archived);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/start - Start an agent process
  router.post('/:id/start', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const validated = StartAgentRequestSchema.parse(req.body ?? {});
      const started = await agentService.startAgent(id, validated);
      res.json(started);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/stop - Stop an agent process
  router.post('/:id/stop', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const validated = StopAgentRequestSchema.parse(req.body ?? {});
      const stopped = await agentService.stopAgent(id, validated);
      res.json(stopped);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/agents/:id/stdin & /api/agents/:id/input - Send input to running agent process
  const stdinHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const validated = AgentStdinRequestSchema.parse(req.body ?? {});
      await agentService.writeInput(id, validated.data);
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
      const validated = AgentResizeRequestSchema.parse(req.body ?? {});
      await agentService.resizeProcess(id, validated.cols, validated.rows);
      res.json({ success: true, agentId: id, cols: validated.cols, rows: validated.rows });
    } catch (err) {
      next(err);
    }
  });

  // DELETE /api/agents/:id - Permanently delete (fire) an agent
  router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getAgentId(req);
      const validated = ArchiveAgentSchema.parse(req.body ?? {});
      const deleted = await agentService.deleteAgent(id, validated);
      if (!deleted) {
        throw new AgentNotFoundError(id);
      }
      res.json({ deleted: true, id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

