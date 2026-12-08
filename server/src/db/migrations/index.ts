import type Database from 'better-sqlite3';
import { migration001 } from './001_initial_schema.js';
import { migration002 } from './002_agent_domain.js';
import { migration003 } from './003_tasks_and_attempts.js';
import { migration004 } from './004_github_integration.js';
import { migration005 } from './005_personalization.js';
import { migration006 } from './006_creature_variant.js';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
  down?: (db: Database.Database) => void;
}

export const migrations: Migration[] = [
  migration001,
  migration002,
  migration003,
  migration004,
  migration005,
  migration006
];
