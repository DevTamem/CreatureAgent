import type Database from 'better-sqlite3';
import { TaskAttemptSchema, type TaskAttempt } from '@creature/shared';
import type {
  ITaskAttemptRepository,
  CreateTaskAttemptInput,
  UpdateTaskAttemptInput
} from '../interfaces.js';
import { DatabaseError } from '../../db/errors.js';

interface AttemptRow {
  id: string;
  task_id: string;
  agent_id: string | null;
  status: string;
  prompt_snapshot: string | null;
  started_at: string;
  ended_at: string | null;
  exit_code: number | null;
  error_message: string | null;
  result_metadata: string | null;
}

function rowToAttempt(row: AttemptRow): TaskAttempt {
  let parsedMetadata: Record<string, unknown> | null = null;
  if (row.result_metadata) {
    try {
      parsedMetadata = JSON.parse(row.result_metadata) as Record<string, unknown>;
    } catch {
      parsedMetadata = null;
    }
  }

  return TaskAttemptSchema.parse({
    id: row.id,
    taskId: row.task_id,
    agentId: row.agent_id ?? null,
    status: row.status,
    promptSnapshot: row.prompt_snapshot ?? null,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? null,
    exitCode: row.exit_code ?? null,
    errorMessage: row.error_message ?? null,
    resultMetadata: parsedMetadata
  });
}

export class SqliteAttemptRepository implements ITaskAttemptRepository {
  constructor(private readonly db: Database.Database) {}

  public async findById(id: string): Promise<TaskAttempt | null> {
    try {
      const stmt = this.db.prepare('SELECT * FROM attempts WHERE id = ?');
      const row = stmt.get(id) as AttemptRow | undefined;
      return row ? rowToAttempt(row) : null;
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find attempt by ID ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async findByTaskId(taskId: string): Promise<TaskAttempt[]> {
    try {
      const stmt = this.db.prepare('SELECT * FROM attempts WHERE task_id = ? ORDER BY started_at ASC');
      const rows = stmt.all(taskId) as AttemptRow[];
      return rows.map(rowToAttempt);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to find attempts for task ${taskId}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async create(input: CreateTaskAttemptInput): Promise<TaskAttempt> {
    try {
      const startedAt = input.startedAt ?? new Date().toISOString();
      const agentId = input.agentId ?? null;
      const endedAt = input.endedAt ?? null;
      const exitCode = input.exitCode ?? null;
      const errorMessage = input.errorMessage ?? null;
      const promptSnapshot = input.promptSnapshot ?? null;
      const resultMetadata = input.resultMetadata ? JSON.stringify(input.resultMetadata) : null;

      const stmt = this.db.prepare(`
        INSERT INTO attempts (id, task_id, agent_id, status, prompt_snapshot, started_at, ended_at, exit_code, error_message, result_metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        input.id,
        input.taskId,
        agentId,
        input.status,
        promptSnapshot,
        startedAt,
        endedAt,
        exitCode,
        errorMessage,
        resultMetadata
      );

      return TaskAttemptSchema.parse({
        id: input.id,
        taskId: input.taskId,
        agentId,
        status: input.status,
        promptSnapshot,
        startedAt,
        endedAt,
        exitCode,
        errorMessage,
        resultMetadata: input.resultMetadata ?? null
      });
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to create attempt ${input.id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }

  public async update(id: string, updates: UpdateTaskAttemptInput): Promise<TaskAttempt | null> {
    try {
      const existing = await this.findById(id);
      if (!existing) {
        return null;
      }

      const sets: string[] = [];
      const values: unknown[] = [];

      if (updates.status !== undefined) {
        sets.push('status = ?');
        values.push(updates.status);
      }
      if (updates.promptSnapshot !== undefined) {
        sets.push('prompt_snapshot = ?');
        values.push(updates.promptSnapshot);
      }
      if (updates.endedAt !== undefined) {
        sets.push('ended_at = ?');
        values.push(updates.endedAt);
      }
      if (updates.exitCode !== undefined) {
        sets.push('exit_code = ?');
        values.push(updates.exitCode);
      }
      if (updates.errorMessage !== undefined) {
        sets.push('error_message = ?');
        values.push(updates.errorMessage);
      }
      if (updates.resultMetadata !== undefined) {
        sets.push('result_metadata = ?');
        values.push(updates.resultMetadata ? JSON.stringify(updates.resultMetadata) : null);
      }

      if (sets.length === 0) {
        return existing;
      }

      values.push(id);

      const sql = `UPDATE attempts SET ${sets.join(', ')} WHERE id = ?`;
      this.db.prepare(sql).run(...values);

      return this.findById(id);
    } catch (err: unknown) {
      throw new DatabaseError(
        `Failed to update attempt ${id}: ${err instanceof Error ? err.message : String(err)}`,
        err
      );
    }
  }
}
