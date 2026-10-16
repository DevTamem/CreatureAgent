import type Database from 'better-sqlite3';
import { migration001 } from './001_initial_schema.js';
import { migration002 } from './002_agent_domain.js';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
  down?: (db: Database.Database) => void;
}

export const migrations: Migration[] = [
  migration001,
  migration002
];

