import type Database from 'better-sqlite3';
import { migration001 } from './001_initial_schema.js';
import { migration002 } from './002_agent_domain.js';
import { migration003 } from './003_tasks_and_attempts.js';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
  down?: (db: Database.Database) => void;
}

export const migrations: Migration[] = [
  migration001,
  migration002,
  migration003
];

