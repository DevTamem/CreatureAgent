import type Database from 'better-sqlite3';
import {
  AgentSchema,
  CreatureWearablesSchema,
  isSafeCatalogId,
  resolveCreatureVariantId,
  type Agent,
  type CreatureWearables
} from '@creature/shared';
import type {
  IAgentRepository,
  CreateAgentInput,
  UpdateAgentInput,
  AgentFilter
} from '../interfaces.js';
import { DatabaseError } from '../../db/errors.js';

interface AgentRow {
  id: string;
  name: string;
  role: string;
  species_id: string;
  appearance_id: string;
  variant?: string | null;
  profile_id: string;
  workspace: string;
  repository_id: string | null;
  version: number;
  status: Agent['status'];
  desk_id: string | null;
  wearables: string | null;
  metadata: string | null;
  archived_at: string | null;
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

  let wearables: CreatureWearables | undefined;
  if (row.wearables) {
    try {
      const parsedWearables = JSON.parse(row.wearables);
      const safe = CreatureWearablesSchema.safeParse(parsedWearables);
      if (safe.success) {
        wearables = safe.data;
      }
    } catch {
      wearables = undefined;
    }
  }

  const safeSpeciesId = isSafeCatalogId(row.species_id) ? row.species_id : 'default';
  const safeAppearanceId = isSafeCatalogId(row.appearance_id) ? row.appearance_id : 'default';

  return AgentSchema.parse({
    id: row.id,
    name: row.name,
    role: row.role,
    speciesId: safeSpeciesId,
    appearanceId: safeAppearanceId,
    variant: resolveCreatureVariantId(row.variant),
    profileId: row.profile_id ?? 'mock',
    workspace: row.workspace ?? './workspaces/default',
    repositoryId: row.repository_id ?? null,
    version: row.version ?? 1,
    status: row.status,
    deskId: row.desk_id ?? null,
    wearables,
    metadata,
    archivedAt: row.archived_at ?? null,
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

  public async findByDeskId(deskId: string): Promise<Agent | null> {
    try {
      const stmt = this.db.prepare(
        'SELECT * FROM agents WHERE desk_id = ? AND archived_at IS NULL LIMIT 1'
      );
      const row = stmt.get(deskId) as AgentRow | undefined;
      return row ? rowToAgent(row) : null;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find agent by desk ID ${deskId}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async findAll(filter?: AgentFilter): Promise<Agent[]> {
    try {
      const sql = filter?.includeArchived
        ? 'SELECT * FROM agents ORDER BY created_at ASC'
        : 'SELECT * FROM agents WHERE archived_at IS NULL ORDER BY created_at ASC';
      const stmt = this.db.prepare(sql);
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
      const role = input.role ?? 'Engineer';
      const status = input.status ?? 'idle';
      const speciesId = input.speciesId ?? 'default';
      const appearanceId = input.appearanceId ?? 'default';
      const variant = resolveCreatureVariantId(input.variant);
      const profileId = input.profileId ?? 'mock';
      const workspace = input.workspace ?? './workspaces/default';
      const repositoryId = input.repositoryId ?? null;
      const deskId = input.deskId ?? null;
      const wearablesStr = input.wearables ? JSON.stringify(input.wearables) : null;
      const metadataStr = input.metadata ? JSON.stringify(input.metadata) : null;
      const version = 1;

      const tx = this.db.transaction(() => {
        const stmt = this.db.prepare(`
          INSERT INTO agents (
            id, name, role, species_id, appearance_id, variant, profile_id,
            workspace, repository_id, version, status, desk_id,
            wearables, metadata, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        stmt.run(
          input.id,
          input.name,
          role,
          speciesId,
          appearanceId,
          variant,
          profileId,
          workspace,
          repositoryId,
          version,
          status,
          deskId,
          wearablesStr,
          metadataStr,
          createdAt,
          updatedAt
        );

        if (deskId) {
          this.db
            .prepare('UPDATE desks SET assigned_agent_id = ?, updated_at = ? WHERE id = ?')
            .run(input.id, updatedAt, deskId);
        }
      });

      tx();

      return AgentSchema.parse({
        id: input.id,
        name: input.name,
        role,
        speciesId,
        appearanceId,
        variant,
        profileId,
        workspace,
        repositoryId,
        version,
        status,
        deskId,
        wearables: input.wearables ?? undefined,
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
      if (updates.speciesId !== undefined) {
        sets.push('species_id = ?');
        values.push(updates.speciesId);
      }
      if (updates.appearanceId !== undefined) {
        sets.push('appearance_id = ?');
        values.push(updates.appearanceId);
      }
      if (updates.variant !== undefined) {
        sets.push('variant = ?');
        values.push(resolveCreatureVariantId(updates.variant));
      }
      if (updates.profileId !== undefined) {
        sets.push('profile_id = ?');
        values.push(updates.profileId);
      }
      if (updates.workspace !== undefined) {
        sets.push('workspace = ?');
        values.push(updates.workspace);
      }
      if (updates.repositoryId !== undefined) {
        sets.push('repository_id = ?');
        values.push(updates.repositoryId);
      }
      if (updates.status !== undefined) {
        sets.push('status = ?');
        values.push(updates.status);
      }
      if (updates.deskId !== undefined) {
        sets.push('desk_id = ?');
        values.push(updates.deskId);
      }
      if (updates.wearables !== undefined) {
        sets.push('wearables = ?');
        values.push(updates.wearables ? JSON.stringify(updates.wearables) : null);
      }
      if (updates.metadata !== undefined) {
        sets.push('metadata = ?');
        values.push(updates.metadata ? JSON.stringify(updates.metadata) : null);
      }
      if (updates.archivedAt !== undefined) {
        sets.push('archived_at = ?');
        values.push(updates.archivedAt);
      }

      // Increment version on update
      sets.push('version = version + 1');

      const updatedAt = updates.updatedAt ?? new Date().toISOString();
      sets.push('updated_at = ?');
      values.push(updatedAt);

      values.push(id);

      const sql = `UPDATE agents SET ${sets.join(', ')} WHERE id = ?`;
      const tx = this.db.transaction(() => {
        if (updates.deskId !== undefined) {
          if (existing.deskId && existing.deskId !== updates.deskId) {
            this.db
              .prepare(
                'UPDATE desks SET assigned_agent_id = NULL, updated_at = ? WHERE id = ? AND assigned_agent_id = ?'
              )
              .run(updatedAt, existing.deskId, id);
          }

          if (updates.deskId !== null && updates.displaceOccupant) {
            this.db
              .prepare(
                'UPDATE agents SET desk_id = NULL, version = version + 1, updated_at = ? WHERE desk_id = ? AND id != ? AND archived_at IS NULL'
              )
              .run(updatedAt, updates.deskId, id);
          }
        }

        this.db.prepare(sql).run(...values);

        if (updates.deskId !== undefined && updates.deskId !== null) {
          this.db
            .prepare('UPDATE desks SET assigned_agent_id = ?, updated_at = ? WHERE id = ?')
            .run(id, updatedAt, updates.deskId);
        }
      });

      tx();

      return this.findById(id);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to update agent ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async archive(id: string): Promise<Agent | null> {
    try {
      const existing = await this.findById(id);
      if (!existing) {
        return null;
      }

      const now = new Date().toISOString();
      const tx = this.db.transaction(() => {
        if (existing.deskId) {
          this.db
            .prepare(
              'UPDATE desks SET assigned_agent_id = NULL, updated_at = ? WHERE id = ? AND assigned_agent_id = ?'
            )
            .run(now, existing.deskId, id);
        }
        this.db
          .prepare(`
            UPDATE agents
            SET archived_at = ?, desk_id = NULL, version = version + 1, updated_at = ?
            WHERE id = ?
          `)
          .run(now, now, id);
      });
      tx();

      return this.findById(id);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to archive agent ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async delete(id: string): Promise<boolean> {
    try {
      const now = new Date().toISOString();
      let changes = 0;
      const tx = this.db.transaction(() => {
        this.db
          .prepare('UPDATE desks SET assigned_agent_id = NULL, updated_at = ? WHERE assigned_agent_id = ?')
          .run(now, id);
        const result = this.db.prepare('DELETE FROM agents WHERE id = ?').run(id);
        changes = result.changes;
      });
      tx();
      return changes > 0;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to delete agent ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }
}
