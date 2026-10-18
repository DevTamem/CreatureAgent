import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { DeskIdSchema, DeskPositionSchema } from '@creature/shared';
import type { IDeskRepository } from '../repositories/interfaces.js';

export const DEFAULT_OFFICE_DESKS = [
  { id: 'desk-1', name: 'Desk 1 — Sunlight Window', position: { x: -4, y: 0, z: -3 }, rotation: 0 },
  { id: 'desk-2', name: 'Desk 2 — North Corner', position: { x: 0, y: 0, z: -3 }, rotation: 0 },
  { id: 'desk-3', name: 'Desk 3 — Plant Nook', position: { x: 4, y: 0, z: -3 }, rotation: 0 },
  { id: 'desk-4', name: 'Desk 4 — Center Pod A', position: { x: -4, y: 0, z: 2 }, rotation: 180 },
  { id: 'desk-5', name: 'Desk 5 — Center Pod B', position: { x: 0, y: 0, z: 2 }, rotation: 180 },
  { id: 'desk-6', name: 'Desk 6 — Task Board Bay', position: { x: 4, y: 0, z: 2 }, rotation: 180 }
] as const;

export async function ensureDefaultDesks(deskRepo: IDeskRepository): Promise<void> {
  const existing = await deskRepo.findAll();
  if (existing.length > 0) return;
  for (const desk of DEFAULT_OFFICE_DESKS) {
    const found = await deskRepo.findById(desk.id);
    if (!found) {
      await deskRepo.create({
        id: desk.id,
        name: desk.name,
        position: desk.position,
        rotation: desk.rotation
      });
    }
  }
}

const CreateDeskRequestSchema = z
  .object({
    id: DeskIdSchema,
    name: z.string().trim().min(1).max(100),
    position: DeskPositionSchema.optional().default({ x: 0, y: 0, z: 0 }),
    rotation: z.number().optional().default(0)
  })
  .strict();

export function createDeskRouter(deskRepo: IDeskRepository): Router {
  const router = Router();

  router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await ensureDefaultDesks(deskRepo);
      const desks = await deskRepo.findAll();
      res.json(desks);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const validated = CreateDeskRequestSchema.parse(req.body);
      const created = await deskRepo.create(validated);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

