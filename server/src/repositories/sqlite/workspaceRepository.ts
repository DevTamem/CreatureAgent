import type Database from 'better-sqlite3';
import { WorkspaceRepositorySchema, type WorkspaceRepository } from '@creature/shared';
import type {
  IWorkspaceRepositoryRepository,
  CreateWorkspaceRepositoryInput
} from '../interfaces.js';
import { DatabaseError } from '../../db/errors.js';

interface RepositoryRow {
  id: string;
  name: string;
  path: string;
  created_at: string;
  updated_at: string;
}

function rowToRepo(row: RepositoryRow): WorkspaceRepository {
  return WorkspaceRepositorySchema.parse({
    id: row.id,
    name: row.name,
    path: row.path,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}

export class SqliteWorkspaceRepositoryRepository implements IWorkspaceRepositoryRepository {
  constructor(private readonly db: Database.Database) {}

  public async findById(id: string): Promise<WorkspaceRepository | null> {
    try {
      const stmt = this.db.prepare('SELECT * FROM repositories WHERE id = ?');
      const row = stmt.get(id) as RepositoryRow | undefined;
      return row ? rowToRepo(row) : null;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find repository by ID ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async findAll(): Promise<WorkspaceRepository[]> {
    try {
      const stmt = this.db.prepare('SELECT * FROM repositories ORDER BY created_at ASC');
      const rows = stmt.all() as RepositoryRow[];
      return rows.map(rowToRepo);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find repositories: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async create(input: CreateWorkspaceRepositoryInput): Promise<WorkspaceRepository> {
    try {
      const now = new Date().toISOString();
      const createdAt = input.createdAt ?? now;
      const updatedAt = input.updatedAt ?? now;

      const stmt = this.db.prepare(`
        INSERT INTO repositories (id, name, path, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `);

      stmt.run(input.id, input.name, input.path, createdAt, updatedAt);

      return WorkspaceRepositorySchema.parse({
        id: input.id,
        name: input.name,
        path: input.path,
        createdAt,
        updatedAt
      });
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to create repository ${input.id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async delete(id: string): Promise<boolean> {
    try {
      const stmt = this.db.prepare('DELETE FROM repositories WHERE id = ?');
      const result = stmt.run(id);
      return result.changes > 0;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to delete repository ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }
}

