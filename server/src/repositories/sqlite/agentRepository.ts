import type Database from 'better-sqlite3';
import { AgentSchema, type Agent } from '@creature/shared';
import type {
  IAgentRepository,
  CreateAgentInput,
  UpdateAgentInput
} from '../interfaces.js';
import { DatabaseError } from '../../db/errors.js';

interface AgentRow {
  id: string;
  name: string;
  role: string;
  status: Agent['status'];
  desk_id: string | null;
  metadata: string | null;
  created_at: string;
  updated_at: string;
}

function rowToAgent(row: AgentRow): Agent {
  let metadata: Record<string, unknown> | undefined;
  if (row.metadata) {
    try {
      metadata = JSON.parse(row.metadata) as Record<string, unknown>;
    } catch {
      metadata = undefined;
    }
  }

  return AgentSchema.parse({
    id: row.id,
    name: row.name,
    role: row.role,
    status: row.status,
    deskId: row.desk_id ?? null,
    metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

export class SqliteAgentRepository implements IAgentRepository {
  constructor(private readonly db: Database.Database) {}

  public async findById(id: string): Promise<Agent | null> {
    try {
      const stmt = this.db.prepare('SELECT * FROM agents WHERE id = ?');
      const row = stmt.get(id) as AgentRow | undefined;
      return row ? rowToAgent(row) : null;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find agent by ID ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async findAll(): Promise<Agent[]> {
    try {
      const stmt = this.db.prepare('SELECT * FROM agents ORDER BY created_at ASC');
      const rows = stmt.all() as AgentRow[];
      return rows.map(rowToAgent);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find agents: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async create(input: CreateAgentInput): Promise<Agent> {
    try {
      const now = new Date().toISOString();
      const createdAt = input.createdAt ?? now;
      const updatedAt = input.updatedAt ?? now;
      const status = input.status ?? 'idle';
      const deskId = input.deskId ?? null;
      const metadataStr = input.metadata ? JSON.stringify(input.metadata) : null;

      const stmt = this.db.prepare(`
        INSERT INTO agents (id, name, role, status, desk_id, metadata, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        input.id,
        input.name,
        input.role,
        status,
        deskId,
        metadataStr,
        createdAt,
        updatedAt
      );

      return AgentSchema.parse({
        id: input.id,
        name: input.name,
        role: input.role,
        status,
        deskId,
        metadata: input.metadata,
        createdAt,
        updatedAt
      });
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to create agent ${input.id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async update(id: string, updates: UpdateAgentInput): Promise<Agent | null> {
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
      if (updates.role !== undefined) {
        sets.push('role = ?');
        values.push(updates.role);
      }
      if (updates.status !== undefined) {
        sets.push('status = ?');
        values.push(updates.status);
      }
      if (updates.deskId !== undefined) {
        sets.push('desk_id = ?');
        values.push(updates.deskId);
      }
      if (updates.metadata !== undefined) {
        sets.push('metadata = ?');
        values.push(updates.metadata ? JSON.stringify(updates.metadata) : null);
      }

      const updatedAt = updates.updatedAt ?? new Date().toISOString();
      sets.push('updated_at = ?');
      values.push(updatedAt);

      values.push(id);

      const sql = `UPDATE agents SET ${sets.join(', ')} WHERE id = ?`;
      this.db.prepare(sql).run(...values);

      return this.findById(id);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to update agent ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async delete(id: string): Promise<boolean> {
    try {
      const stmt = this.db.prepare('DELETE FROM agents WHERE id = ?');
      const result = stmt.run(id);
      return result.changes > 0;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to delete agent ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }
}

