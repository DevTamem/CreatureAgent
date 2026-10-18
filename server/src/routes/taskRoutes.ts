import { Router, type Request, type Response, type NextFunction } from 'express';
import type { TaskService } from '../services/taskService.js';
import {
  AssignTaskSchema,
  ConfirmPromptSchema,
  ExecuteTaskSchema,
  TaskStatusSchema
} from '@creature/shared';

function getTaskId(req: Request): string {
  const { id } = req.params;
  return Array.isArray(id) ? id[0] : id;
}

export function createTaskRouter(taskService: TaskService): Router {
  const router = Router();

  // GET /api/tasks - List tasks with optional filters
  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status =
        typeof req.query.status === 'string'
          ? TaskStatusSchema.parse(req.query.status)
          : undefined;
      const assignedAgentId = typeof req.query.assignedAgentId === 'string' ? req.query.assignedAgentId : undefined;
      const repositoryId = typeof req.query.repositoryId === 'string' ? req.query.repositoryId : undefined;

      const tasks = await taskService.listTasks({
        status,
        assignedAgentId,
        repositoryId
      });
      res.json(tasks);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/tasks - Create task
  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const created = await taskService.createTask(req.body);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/tasks/:id - Get task by ID
  router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const task = await taskService.getTask(id);
      res.json(task);
    } catch (err) {
      next(err);
    }
  });

  // PUT or PATCH /api/tasks/:id - Update task
  const updateHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const updated = await taskService.updateTask(id, req.body);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  };
  router.put('/:id', updateHandler);
  router.patch('/:id', updateHandler);

  // DELETE /api/tasks/:id - Cancel or delete task
  router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const cancelled = await taskService.cancelTask(id);
      res.json(cancelled);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/tasks/:id/assign - Assign or unassign agent
  router.post('/:id/assign', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const validated = AssignTaskSchema.parse(req.body);
      const assigned = await taskService.assignTask(id, validated.agentId);
      res.json(assigned);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/tasks/:id/preview-prompt - Generate prompt preview
  router.get('/:id/preview-prompt', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const preview = await taskService.previewPrompt(id);
      res.json(preview);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/tasks/:id/confirm-prompt - Explicitly confirm prompt snapshot
  router.post('/:id/confirm-prompt', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const validated = ConfirmPromptSchema.parse(req.body);
      const confirmed = await taskService.confirmPrompt(id, validated);
      res.json(confirmed);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/tasks/:id/execute - Execute task
  router.post('/:id/execute', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const validated = ExecuteTaskSchema.parse(req.body ?? {});
      const result = await taskService.executeTask(id, validated);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/tasks/:id/cancel - Cancel task
  router.post('/:id/cancel', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const cancelled = await taskService.cancelTask(id);
      res.json(cancelled);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/tasks/:id/retry - Retry failed or cancelled task
  router.post('/:id/retry', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const retried = await taskService.retryTask(id);
      res.json(retried);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/tasks/:id/attempts - List attempts for task
  router.get('/:id/attempts', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = getTaskId(req);
      const attempts = await taskService.listAttempts(id);
      res.json(attempts);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

