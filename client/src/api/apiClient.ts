import {
  ApiErrorSchema,
  type Agent,
  type CreateAgentDto,
  type UpdateAgentDto,
  type Desk,
  type PublicAppConfig,
  type UpdateAppConfig,
  type Task,
  type CreateTaskDto,
  type UpdateTaskDto,
  type TaskFilter,
  type TaskPromptPreviewResponse,
  type ExecuteTaskDto,
  type TaskAttempt,
  type StopAgentProcessDto,
  type WorkspaceRepository,
  type CreateGithubRepositoryDto,
  type PaginatedGithubIssues,
  type PaginatedGithubPullRequests,
  type ImportGithubIssueDto,
  type ImportGithubIssueResponse,
  type SystemMetrics,
  type CreatureWearables,
  type DeskAccessories
} from '@creature/shared';

export interface HealthResponse {
  status: string;
  timestamp: string;
  uptime: number;
}

export interface StartAgentRequestDto {
  taskId?: string;
  sessionId?: string;
  cols?: number;
  rows?: number;
  prompt?: string;
  mode?: 'auto' | 'plan' | 'accept-edits';
  model?: string;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  mockScenario?:
    | 'default'
    | 'welcome'
    | 'controlled_output'
    | 'input_echo'
    | 'needs_input'
    | 'success'
    | 'nonzero_exit'
    | 'startup_failure'
    | 'crash';
  mockOptions?: Record<string, unknown>;
}

export class CreatureApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly requestId?: string;
  public readonly isNetworkError: boolean;

  constructor(options: {
    code: string;
    message: string;
    status: number;
    requestId?: string;
    isNetworkError?: boolean;
  }) {
    super(options.message);
    this.name = 'CreatureApiError';
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export class CreatureApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? ((...args) => globalThis.fetch(...args));
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers = new Headers(init.headers);
    if (init.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        ...init,
        headers
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network request failed';
      throw new CreatureApiError({
        code: 'BACKEND_UNREACHABLE',
        message: `Cannot reach Creature Office backend (${msg})`,
        status: 0,
        isNetworkError: true
      });
    }

    let body: unknown = null;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      try {
        body = await response.json();
      } catch {
        body = null;
      }
    } else {
      const text = await response.text().catch(() => '');
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          body = { message: text };
        }
      }
    }

    if (!response.ok) {
      const parsedError = ApiErrorSchema.safeParse(body);
      if (parsedError.success) {
        throw new CreatureApiError({
          code: parsedError.data.code,
          message: parsedError.data.message,
          status: response.status,
          requestId: parsedError.data.requestId
        });
      }

      const fallbackObj = (body ?? {}) as Record<string, unknown>;
      throw new CreatureApiError({
        code: typeof fallbackObj.code === 'string' ? fallbackObj.code : `HTTP_${response.status}`,
        message:
          typeof fallbackObj.message === 'string'
            ? fallbackObj.message
            : `Request failed with status ${response.status}`,
        status: response.status,
        requestId:
          typeof fallbackObj.requestId === 'string'
            ? fallbackObj.requestId
            : response.headers.get('x-request-id') ?? undefined
      });
    }

    return body as T;
  }

  // --- Health ---
  public async getHealth(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/api/health');
  }

  // --- System Telemetry (P18.3) ---
  public async getSystemMetrics(): Promise<SystemMetrics> {
    return this.request<SystemMetrics>('/api/system/metrics');
  }

  // --- Config ---
  public async getConfig(): Promise<PublicAppConfig> {
    return this.request<PublicAppConfig>('/api/config');
  }

  public async updateConfig(updates: UpdateAppConfig): Promise<PublicAppConfig> {
    return this.request<PublicAppConfig>('/api/config', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  // --- Desks ---
  public async listDesks(): Promise<Desk[]> {
    return this.request<Desk[]>('/api/desks');
  }

  public async updateDeskAccessories(
    id: string,
    accessories: DeskAccessories
  ): Promise<Desk> {
    return this.request<Desk>(`/api/desks/${encodeURIComponent(id)}/accessories`, {
      method: 'PATCH',
      body: JSON.stringify(accessories)
    });
  }

  // --- Agents ---
  public async listAgents(options?: { includeArchived?: boolean }): Promise<Agent[]> {
    const query = options?.includeArchived ? '?includeArchived=true' : '';
    return this.request<Agent[]>(`/api/agents${query}`);
  }

  public async getAgent(id: string): Promise<Agent> {
    return this.request<Agent>(`/api/agents/${encodeURIComponent(id)}`);
  }

  public async createAgent(input: CreateAgentDto): Promise<Agent> {
    return this.request<Agent>('/api/agents', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  public async updateAgent(id: string, updates: UpdateAgentDto): Promise<Agent> {
    return this.request<Agent>(`/api/agents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  public async updateAgentWearables(
    id: string,
    wearables: CreatureWearables
  ): Promise<Agent> {
    return this.request<Agent>(`/api/agents/${encodeURIComponent(id)}/wearables`, {
      method: 'PATCH',
      body: JSON.stringify(wearables)
    });
  }

  public async archiveAgent(
    id: string,
    options: { confirmStop?: boolean } = {}
  ): Promise<Agent> {
    return this.request<Agent>(`/api/agents/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify(options)
    });
  }

  public async deleteAgent(
    id: string,
    options: { confirmStop?: boolean } = {}
  ): Promise<{ deleted: boolean; id: string }> {
    return this.request<{ deleted: boolean; id: string }>(
      `/api/agents/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        body: JSON.stringify(options)
      }
    );
  }

  public async startAgent(id: string, options: StartAgentRequestDto = {}): Promise<Agent> {
    return this.request<Agent>(`/api/agents/${encodeURIComponent(id)}/start`, {
      method: 'POST',
      body: JSON.stringify(options)
    });
  }

  public async stopAgent(id: string, options: StopAgentProcessDto = {}): Promise<Agent> {
    return this.request<Agent>(`/api/agents/${encodeURIComponent(id)}/stop`, {
      method: 'POST',
      body: JSON.stringify(options)
    });
  }

  public async sendAgentInput(id: string, data: string): Promise<{ success: boolean; agentId: string }> {
    return this.request<{ success: boolean; agentId: string }>(
      `/api/agents/${encodeURIComponent(id)}/stdin`,
      {
        method: 'POST',
        body: JSON.stringify({ data })
      }
    );
  }

  public async resizeAgent(
    id: string,
    cols: number,
    rows: number
  ): Promise<{ success: boolean; agentId: string; cols: number; rows: number }> {
    return this.request<{ success: boolean; agentId: string; cols: number; rows: number }>(
      `/api/agents/${encodeURIComponent(id)}/resize`,
      {
        method: 'POST',
        body: JSON.stringify({ cols, rows })
      }
    );
  }

  // --- Tasks ---
  public async listTasks(filter?: TaskFilter): Promise<Task[]> {
    const params = new URLSearchParams();
    if (filter?.status) params.set('status', filter.status);
    if (filter?.assignedAgentId) params.set('assignedAgentId', filter.assignedAgentId);
    if (filter?.repositoryId) params.set('repositoryId', filter.repositoryId);
    const qs = params.toString();
    return this.request<Task[]>(`/api/tasks${qs ? `?${qs}` : ''}`);
  }

  public async getTask(id: string): Promise<Task> {
    return this.request<Task>(`/api/tasks/${encodeURIComponent(id)}`);
  }

  public async createTask(input: CreateTaskDto): Promise<Task> {
    return this.request<Task>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  public async updateTask(id: string, updates: UpdateTaskDto): Promise<Task> {
    return this.request<Task>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  public async assignTask(id: string, agentId: string | null): Promise<Task> {
    return this.request<Task>(`/api/tasks/${encodeURIComponent(id)}/assign`, {
      method: 'POST',
      body: JSON.stringify({ agentId })
    });
  }

  public async previewTaskPrompt(id: string): Promise<TaskPromptPreviewResponse> {
    return this.request<TaskPromptPreviewResponse>(
      `/api/tasks/${encodeURIComponent(id)}/preview-prompt`
    );
  }

  public async confirmTaskPrompt(id: string, promptSnapshot?: string): Promise<Task> {
    return this.request<Task>(`/api/tasks/${encodeURIComponent(id)}/confirm-prompt`, {
      method: 'POST',
      body: JSON.stringify(promptSnapshot !== undefined ? { promptSnapshot } : {})
    });
  }

  public async executeTask(id: string, options: ExecuteTaskDto = {}): Promise<Task> {
    return this.request<Task>(`/api/tasks/${encodeURIComponent(id)}/execute`, {
      method: 'POST',
      body: JSON.stringify(options)
    });
  }

  public async cancelTask(id: string): Promise<Task> {
    return this.request<Task>(`/api/tasks/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  public async deleteTask(id: string): Promise<{ deleted: boolean; id: string }> {
    return this.request<{ deleted: boolean; id: string }>(
      `/api/tasks/${encodeURIComponent(id)}`,
      {
        method: 'DELETE'
      }
    );
  }

  public async retryTask(id: string): Promise<Task> {
    return this.request<Task>(`/api/tasks/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  public async listTaskAttempts(id: string): Promise<TaskAttempt[]> {
    return this.request<TaskAttempt[]>(`/api/tasks/${encodeURIComponent(id)}/attempts`);
  }

  // --- Optional GitHub Integration (P15) ---
  public async listGithubRepositories(): Promise<WorkspaceRepository[]> {
    return this.request<WorkspaceRepository[]>('/api/github/repositories');
  }

  public async connectGithubRepository(
    input: CreateGithubRepositoryDto
  ): Promise<WorkspaceRepository> {
    return this.request<WorkspaceRepository>('/api/github/repositories', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  public async deleteGithubRepository(
    id: string
  ): Promise<{ deleted: boolean; id: string }> {
    return this.request<{ deleted: boolean; id: string }>(
      `/api/github/repositories/${encodeURIComponent(id)}`,
      {
        method: 'DELETE'
      }
    );
  }

  public async listGithubIssues(
    repositoryId: string,
    options?: { page?: number; perPage?: number; refresh?: boolean }
  ): Promise<PaginatedGithubIssues> {
    const params = new URLSearchParams();
    if (options?.page) params.set('page', String(options.page));
    if (options?.perPage) params.set('perPage', String(options.perPage));
    if (options?.refresh) params.set('refresh', 'true');
    const qs = params.toString();
    return this.request<PaginatedGithubIssues>(
      `/api/github/repositories/${encodeURIComponent(repositoryId)}/issues${qs ? `?${qs}` : ''}`
    );
  }

  public async listGithubPullRequests(
    repositoryId: string,
    options?: { page?: number; perPage?: number; refresh?: boolean }
  ): Promise<PaginatedGithubPullRequests> {
    const params = new URLSearchParams();
    if (options?.page) params.set('page', String(options.page));
    if (options?.perPage) params.set('perPage', String(options.perPage));
    if (options?.refresh) params.set('refresh', 'true');
    const qs = params.toString();
    return this.request<PaginatedGithubPullRequests>(
      `/api/github/repositories/${encodeURIComponent(repositoryId)}/pulls${qs ? `?${qs}` : ''}`
    );
  }

  public async importGithubIssue(
    repositoryId: string,
    issueNumber: number,
    options: ImportGithubIssueDto = {}
  ): Promise<ImportGithubIssueResponse> {
    return this.request<ImportGithubIssueResponse>(
      `/api/github/repositories/${encodeURIComponent(repositoryId)}/issues/${encodeURIComponent(String(issueNumber))}/import`,
      {
        method: 'POST',
        body: JSON.stringify(options)
      }
    );
  }
}

