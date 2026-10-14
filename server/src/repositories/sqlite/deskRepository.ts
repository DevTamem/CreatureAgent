import type Database from 'better-sqlite3';
import { DeskSchema, type Desk } from '@creature/shared';
import type {
  IDeskRepository,
  CreateDeskInput,
  UpdateDeskInput
} from '../interfaces.js';
import { DatabaseError } from '../../db/errors.js';

interface DeskRow {
  id: string;
  name: string;
  position_x: number;
  position_y: number;
  position_z: number;
  rotation: number;
  assigned_agent_id: string | null;
  created_at: string;
  updated_at: string;
}

function rowToDesk(row: DeskRow): Desk {
  return DeskSchema.parse({
    id: row.id,
    name: row.name,
    position: {
      x: row.position_x,
      y: row.position_y,
      z: row.position_z
    },
    rotation: row.rotation,
    assignedAgentId: row.assigned_agent_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

export class SqliteDeskRepository implements IDeskRepository {
  constructor(private readonly db: Database.Database) {}

  public async findById(id: string): Promise<Desk | null> {
    try {
      const stmt = this.db.prepare('SELECT * FROM desks WHERE id = ?');
      const row = stmt.get(id) as DeskRow | undefined;
      return row ? rowToDesk(row) : null;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find desk by ID ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async findAll(): Promise<Desk[]> {
    try {
      const stmt = this.db.prepare('SELECT * FROM desks ORDER BY created_at ASC');
      const rows = stmt.all() as DeskRow[];
      return rows.map(rowToDesk);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find desks: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async create(input: CreateDeskInput): Promise<Desk> {
    try {
      const now = new Date().toISOString();
      const createdAt = input.createdAt ?? now;
      const updatedAt = input.updatedAt ?? now;
      const rotation = input.rotation ?? 0;
      const assignedAgentId = input.assignedAgentId ?? null;

      const stmt = this.db.prepare(`
        INSERT INTO desks (id, name, position_x, position_y, position_z, rotation, assigned_agent_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        input.id,
        input.name,
        input.position.x,
        input.position.y,
        input.position.z,
        rotation,
        assignedAgentId,
        createdAt,
        updatedAt
      );

      return DeskSchema.parse({
        id: input.id,
        name: input.name,
        position: input.position,
        rotation,
        assignedAgentId,
        createdAt,
        updatedAt
      });
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to create desk ${input.id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async update(id: string, updates: UpdateDeskInput): Promise<Desk | null> {
    try {
      const existing = await this.findById(id);
      if (!existing) {
        return null;
      }

      const sets: string[] = [];
      const values: unknown[] = [];

      if (updates.name !== undefined) {
        sets.push('name = ?');
        values.push(updates.name);
      }
      if (updates.position !== undefined) {
        sets.push('position_x = ?');
        values.push(updates.position.x);
        sets.push('position_y = ?');
        values.push(updates.position.y);
        sets.push('position_z = ?');
        values.push(updates.position.z);
      }
      if (updates.rotation !== undefined) {
        sets.push('rotation = ?');
        values.push(updates.rotation);
      }
      if (updates.assignedAgentId !== undefined) {
        sets.push('assigned_agent_id = ?');
        values.push(updates.assignedAgentId);
      }

      const updatedAt = updates.updatedAt ?? new Date().toISOString();
      sets.push('updated_at = ?');
      values.push(updatedAt);

      values.push(id);

      const sql = `UPDATE desks SET ${sets.join(', ')} WHERE id = ?`;
      this.db.prepare(sql).run(...values);

      return this.findById(id);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to update desk ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async delete(id: string): Promise<boolean> {
    try {
      const stmt = this.db.prepare('DELETE FROM desks WHERE id = ?');
      const result = stmt.run(id);
      return result.changes > 0;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to delete desk ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }
}

