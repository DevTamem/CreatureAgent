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
  owner?: string | null;
  repo_name?: string | null;
  full_name?: string | null;
  html_url?: string | null;
  description?: string | null;
  default_branch?: string | null;
  is_private?: number | null;
  provider_mode?: string | null;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

function rowToRepo(row: RepositoryRow): WorkspaceRepository {
  return WorkspaceRepositorySchema.parse({
    id: row.id,
    name: row.name,
    path: row.path,
    owner: row.owner ?? null,
    repoName: row.repo_name ?? null,
    fullName: row.full_name ?? null,
    htmlUrl: row.html_url ?? null,
    description: row.description ?? null,
    defaultBranch: row.default_branch ?? null,
    isPrivate: Boolean(row.is_private),
    providerMode: row.provider_mode === 'github' ? 'github' : 'mock',
    verifiedAt: row.verified_at ?? null,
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

  public async findByFullName(fullName: string): Promise<WorkspaceRepository | null> {
    try {
      const stmt = this.db.prepare(
        'SELECT * FROM repositories WHERE LOWER(full_name) = LOWER(?) LIMIT 1'
      );
      const row = stmt.get(fullName) as RepositoryRow | undefined;
      return row ? rowToRepo(row) : null;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find repository by full name ${fullName}: ${err instanceof Error ? err.message : String(err)}`,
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
      const owner = input.owner ?? null;
      const repoName = input.repoName ?? null;
      const fullName = input.fullName ?? null;
      const htmlUrl = input.htmlUrl ?? null;
      const description = input.description ?? null;
      const defaultBranch = input.defaultBranch ?? null;
      const isPrivate = input.isPrivate ? 1 : 0;
      const providerMode = input.providerMode === 'github' ? 'github' : 'mock';
      const verifiedAt = input.verifiedAt ?? null;

      const stmt = this.db.prepare(`
        INSERT INTO repositories (
          id, name, path, owner, repo_name, full_name, html_url, description,
          default_branch, is_private, provider_mode, verified_at, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        input.id,
        input.name,
        input.path,
        owner,
        repoName,
        fullName,
        htmlUrl,
        description,
        defaultBranch,
        isPrivate,
        providerMode,
        verifiedAt,
        createdAt,
        updatedAt
      );

      return WorkspaceRepositorySchema.parse({
        id: input.id,
        name: input.name,
        path: input.path,
        owner,
        repoName,
        fullName,
        htmlUrl,
        description,
        defaultBranch,
        isPrivate: Boolean(isPrivate),
        providerMode,
        verifiedAt,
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
