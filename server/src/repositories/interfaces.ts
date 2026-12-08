import type {
  AppConfig,
  Agent,
  Desk,
  Task,
  TaskAttempt,
  WorkspaceRepository,
  TaskStatus,
  CreatureWearables,
  CreatureVariantId,
  DeskAccessories
} from '@creature/shared';

export interface CreateAgentInput {
  id: string;
  name: string;
  role?: string;
  speciesId?: string;
  appearanceId?: string;
  variant?: CreatureVariantId;
  deskId?: string | null;
  profileId?: string;
  workspace?: string;
  repositoryId?: string | null;
  status?: Agent['status'];
  wearables?: CreatureWearables | null;
  metadata?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateAgentInput {
  name?: string;
  role?: string;
  speciesId?: string;
  appearanceId?: string;
  variant?: CreatureVariantId;
  deskId?: string | null;
  profileId?: string;
  workspace?: string;
  repositoryId?: string | null;
  status?: Agent['status'];
  wearables?: CreatureWearables | null;
  metadata?: Record<string, unknown>;
  archivedAt?: string | null;
  updatedAt?: string;
  displaceOccupant?: boolean;
}

export interface CreateDeskInput {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  rotation?: number;
  assignedAgentId?: string | null;
  accessories?: DeskAccessories | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateDeskInput {
  name?: string;
  position?: { x: number; y: number; z: number };
  rotation?: number;
  assignedAgentId?: string | null;
  accessories?: DeskAccessories | null;
  updatedAt?: string;
}

export interface CreateTaskInput {
  id: string;
  title: string;
  description?: string;
  status?: TaskStatus;
  assignedAgentId?: string | null;
  repositoryId?: string | null;
  externalIssueId?: string | null;
  issueNumber?: number | null;
  issueUrl?: string | null;
  promptSnapshot?: string | null;
  previewConfirmedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  resultMetadata?: Record<string, unknown> | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  assignedAgentId?: string | null;
  repositoryId?: string | null;
  externalIssueId?: string | null;
  issueNumber?: number | null;
  issueUrl?: string | null;
  promptSnapshot?: string | null;
  previewConfirmedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  resultMetadata?: Record<string, unknown> | null;
  updatedAt?: string;
}

export interface TaskFilter {
  status?: TaskStatus;
  assignedAgentId?: string;
  repositoryId?: string;
}

export interface CreateWorkspaceRepositoryInput {
  id: string;
  name: string;
  path: string;
  owner?: string | null;
  repoName?: string | null;
  fullName?: string | null;
  htmlUrl?: string | null;
  description?: string | null;
  defaultBranch?: string | null;
  isPrivate?: boolean;
  providerMode?: 'mock' | 'github';
  verifiedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateTaskAttemptInput {
  id: string;
  taskId: string;
  agentId?: string | null;
  status: string;
  promptSnapshot?: string | null;
  startedAt?: string;
  endedAt?: string | null;
  exitCode?: number | null;
  errorMessage?: string | null;
  resultMetadata?: Record<string, unknown> | null;
}

export interface UpdateTaskAttemptInput {
  status?: string;
  promptSnapshot?: string | null;
  endedAt?: string | null;
  exitCode?: number | null;
  errorMessage?: string | null;
  resultMetadata?: Record<string, unknown> | null;
}

export interface IConfigRepository {
  getConfig(): Promise<AppConfig>;
  saveConfig(config: AppConfig): Promise<AppConfig>;
}

export interface AgentFilter {
  includeArchived?: boolean;
}

export interface IAgentRepository {
  findById(id: string): Promise<Agent | null>;
  findByDeskId(deskId: string): Promise<Agent | null>;
  findAll(filter?: AgentFilter): Promise<Agent[]>;
  create(input: CreateAgentInput): Promise<Agent>;
  update(id: string, updates: UpdateAgentInput): Promise<Agent | null>;
  archive(id: string): Promise<Agent | null>;
  delete(id: string): Promise<boolean>;
}

export interface IDeskRepository {
  findById(id: string): Promise<Desk | null>;
  findAll(): Promise<Desk[]>;
  create(input: CreateDeskInput): Promise<Desk>;
  update(id: string, updates: UpdateDeskInput): Promise<Desk | null>;
  delete(id: string): Promise<boolean>;
}

export interface ITaskRepository {
  findById(id: string): Promise<Task | null>;
  findAll(filter?: TaskFilter): Promise<Task[]>;
  create(input: CreateTaskInput): Promise<Task>;
  update(id: string, updates: UpdateTaskInput): Promise<Task | null>;
  delete(id: string): Promise<boolean>;
}

export interface IWorkspaceRepositoryRepository {
  findById(id: string): Promise<WorkspaceRepository | null>;
  findByFullName?(fullName: string): Promise<WorkspaceRepository | null>;
  findAll(): Promise<WorkspaceRepository[]>;
  create(input: CreateWorkspaceRepositoryInput): Promise<WorkspaceRepository>;
  delete(id: string): Promise<boolean>;
}

export interface ITaskAttemptRepository {
  findById(id: string): Promise<TaskAttempt | null>;
  findByTaskId(taskId: string): Promise<TaskAttempt[]>;
  create(input: CreateTaskAttemptInput): Promise<TaskAttempt>;
  update(id: string, updates: UpdateTaskAttemptInput): Promise<TaskAttempt | null>;
}

