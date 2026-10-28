import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  CreateGithubRepositorySchema,
  GithubPaginationQuerySchema,
  ImportGithubIssueSchema
} from '@creature/shared';
import type { GithubService } from '../services/githubService.js';
import { InvalidGithubRepoError } from '../domain/errors.js';

export function createGithubRouter(githubService: GithubService): Router {
  const router = Router();

  // GET /api/github/repositories
  router.get(
    '/repositories',
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const repos = await githubService.listRepositories();
        res.json(repos);
      } catch (err) {
        next(err);
      }
    }
  );

  // POST /api/github/repositories
  router.post(
    '/repositories',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = CreateGithubRepositorySchema.parse(req.body);
        const created = await githubService.connectRepository(parsed);
        res.status(201).json(created);
      } catch (err) {
        next(err);
      }
    }
  );

  // GET /api/github/repositories/:id
  router.get(
    '/repositories/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const repo = await githubService.getRepository(String(req.params.id));
        res.json(repo);
      } catch (err) {
        next(err);
      }
    }
  );

  // DELETE /api/github/repositories/:id
  router.delete(
    '/repositories/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        await githubService.deleteRepository(id);
        res.json({ deleted: true, id });
      } catch (err) {
        next(err);
      }
    }
  );

  // GET /api/github/repositories/:id/issues
  router.get(
    '/repositories/:id/issues',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        const query = GithubPaginationQuerySchema.parse(req.query);
        const result = await githubService.listIssues(id, query);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // GET /api/github/repositories/:id/pulls
  router.get(
    '/repositories/:id/pulls',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        const query = GithubPaginationQuerySchema.parse(req.query);
        const result = await githubService.listPullRequests(id, query);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // POST /api/github/repositories/:id/issues/:issueNumber/import
  router.post(
    '/repositories/:id/issues/:issueNumber/import',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const id = String(req.params.id);
        const issueNumber = Number(req.params.issueNumber);
        if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
          throw new InvalidGithubRepoError('Issue number must be a positive integer');
        }
        const body = ImportGithubIssueSchema.parse(req.body ?? {});
        const imported = await githubService.importIssueAsTask(id, issueNumber, body);
        res.status(201).json(imported);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

