import type Database from 'better-sqlite3';
import { TaskSchema, type Task } from '@creature/shared';
import type {
  ITaskRepository,
  CreateTaskInput,
  UpdateTaskInput,
  TaskFilter
} from '../interfaces.js';
import { DatabaseError } from '../../db/errors.js';

interface TaskRow {
  id: string;
  title: string;
  description: string;
  status: Task['status'];
  assigned_agent_id: string | null;
  repository_id: string | null;
  created_at: string;
  updated_at: string;
}

function rowToTask(row: TaskRow): Task {
  return TaskSchema.parse({
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    assignedAgentId: row.assigned_agent_id ?? null,
    repositoryId: row.repository_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

export class SqliteTaskRepository implements ITaskRepository {
  constructor(private readonly db: Database.Database) {}

  public async findById(id: string): Promise<Task | null> {
    try {
      const stmt = this.db.prepare('SELECT * FROM tasks WHERE id = ?');
      const row = stmt.get(id) as TaskRow | undefined;
      return row ? rowToTask(row) : null;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find task by ID ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async findAll(filter?: TaskFilter): Promise<Task[]> {
    try {
      const conditions: string[] = [];
      const values: unknown[] = [];

      if (filter?.status) {
        conditions.push('status = ?');
        values.push(filter.status);
      }
      if (filter?.assignedAgentId) {
        conditions.push('assigned_agent_id = ?');
        values.push(filter.assignedAgentId);
      }
      if (filter?.repositoryId) {
        conditions.push('repository_id = ?');
        values.push(filter.repositoryId);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const sql = `SELECT * FROM tasks ${whereClause} ORDER BY created_at ASC`;

      const stmt = this.db.prepare(sql);
      const rows = stmt.all(...values) as TaskRow[];
      return rows.map(rowToTask);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find tasks: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async create(input: CreateTaskInput): Promise<Task> {
    try {
      const now = new Date().toISOString();
      const createdAt = input.createdAt ?? now;
      const updatedAt = input.updatedAt ?? now;
      const status = input.status ?? 'pending';
      const description = input.description ?? '';
      const assignedAgentId = input.assignedAgentId ?? null;
      const repositoryId = input.repositoryId ?? null;

      const stmt = this.db.prepare(`
        INSERT INTO tasks (id, title, description, status, assigned_agent_id, repository_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        input.id,
        input.title,
        description,
        status,
        assignedAgentId,
        repositoryId,
        createdAt,
        updatedAt
      );

      return TaskSchema.parse({
        id: input.id,
        title: input.title,
        description,
        status,
        assignedAgentId,
        repositoryId,
        createdAt,
        updatedAt
      });
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to create task ${input.id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async update(id: string, updates: UpdateTaskInput): Promise<Task | null> {
    try {
      const existing = await this.findById(id);
      if (!existing) {
        return null;
      }

      const sets: string[] = [];
      const values: unknown[] = [];

      if (updates.title !== undefined) {
        sets.push('title = ?');
        values.push(updates.title);
      }
      if (updates.description !== undefined) {
        sets.push('description = ?');
        values.push(updates.description);
      }
      if (updates.status !== undefined) {
        sets.push('status = ?');
        values.push(updates.status);
      }
      if (updates.assignedAgentId !== undefined) {
        sets.push('assigned_agent_id = ?');
        values.push(updates.assignedAgentId);
      }
      if (updates.repositoryId !== undefined) {
        sets.push('repository_id = ?');
        values.push(updates.repositoryId);
      }

      const updatedAt = updates.updatedAt ?? new Date().toISOString();
      sets.push('updated_at = ?');
      values.push(updatedAt);

      values.push(id);

      const sql = `UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`;
      this.db.prepare(sql).run(...values);

      return this.findById(id);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to update task ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async delete(id: string): Promise<boolean> {
    try {
      const stmt = this.db.prepare('DELETE FROM tasks WHERE id = ?');
      const result = stmt.run(id);
      return result.changes > 0;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to delete task ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }
}

