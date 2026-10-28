export class AgentNotFoundError extends Error {
  public readonly code = 'AGENT_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(agentId: string) {
    super(`Agent '${agentId}' not found`);
    this.name = 'AgentNotFoundError';
  }
}

export class DeskNotFoundError extends Error {
  public readonly code = 'DESK_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(deskId: string) {
    super(`Desk '${deskId}' not found`);
    this.name = 'DeskNotFoundError';
  }
}

export class DeskAlreadyOccupiedError extends Error {
  public readonly code = 'DESK_ALREADY_OCCUPIED';
  public readonly statusCode = 409;

  constructor(deskId: string, occupyingAgentId: string) {
    super(`Desk '${deskId}' is already assigned to active agent '${occupyingAgentId}'`);
    this.name = 'DeskAlreadyOccupiedError';
  }
}

export class InvalidProfileError extends Error {
  public readonly code = 'INVALID_PROFILE';
  public readonly statusCode = 400;

  constructor(profileId: string) {
    super(`Profile '${profileId}' is not an approved coding-agent profile`);
    this.name = 'InvalidProfileError';
  }
}

export class ConcurrencyLimitExceededError extends Error {
  public readonly code = 'CONCURRENCY_LIMIT_EXCEEDED';
  public readonly statusCode = 409;

  constructor(limit: number, currentActive: number) {
    super(
      `Cannot start agent process: concurrency limit of ${limit} reached (currently active: ${currentActive})`
    );
    this.name = 'ConcurrencyLimitExceededError';
  }
}

export class AgentConflictError extends Error {
  public readonly code = 'AGENT_CONFLICT';
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = 'AgentConflictError';
  }
}

export class ProcessNotFoundError extends Error {
  public readonly code = 'PROCESS_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(agentId: string) {
    super(`No active process found for agent '${agentId}'`);
    this.name = 'ProcessNotFoundError';
  }
}

export class ProcessSpawnError extends Error {
  public readonly code = 'PROCESS_SPAWN_ERROR';
  public readonly statusCode = 500;

  constructor(message: string) {
    super(message);
    this.name = 'ProcessSpawnError';
  }
}

export class SessionNotFoundError extends Error {
  public readonly code = 'SESSION_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(sessionIdOrAgentId: string) {
    super(`Terminal session '${sessionIdOrAgentId}' not found`);
    this.name = 'SessionNotFoundError';
  }
}

export class SessionClosedError extends Error {
  public readonly code = 'SESSION_CLOSED';
  public readonly statusCode = 400;

  constructor(sessionId: string) {
    super(`Terminal session '${sessionId}' is closed or exited`);
    this.name = 'SessionClosedError';
  }
}

export class UnauthorizedViewerError extends Error {
  public readonly code = 'UNAUTHORIZED_VIEWER';
  public readonly statusCode = 403;

  constructor(message: string = 'Viewer is not authorized or attached to this terminal session') {
    super(message);
    this.name = 'UnauthorizedViewerError';
  }
}

export class RateLimitExceededError extends Error {
  public readonly code = 'RATE_LIMIT_EXCEEDED';
  public readonly statusCode = 429;

  constructor(message: string = 'Terminal rate limit exceeded. Please slow down.') {
    super(message);
    this.name = 'RateLimitExceededError';
  }
}

export class InvalidExecutableError extends Error {
  public readonly code = 'INVALID_EXECUTABLE';
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'InvalidExecutableError';
  }
}

export class ExecutableNotFoundError extends Error {
  public readonly code = 'EXECUTABLE_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(executableNameOrPath: string) {
    super(`Executable '${executableNameOrPath}' not found on system`);
    this.name = 'ExecutableNotFoundError';
  }
}

export class TaskNotFoundError extends Error {
  public readonly code = 'TASK_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(taskId: string) {
    super(`Task '${taskId}' not found`);
    this.name = 'TaskNotFoundError';
  }
}

export class TaskConflictError extends Error {
  public readonly code = 'TASK_CONFLICT';
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = 'TaskConflictError';
  }
}

export class TaskUnconfirmedError extends Error {
  public readonly code = 'TASK_UNCONFIRMED';
  public readonly statusCode = 400;

  constructor(message: string = 'Task prompt preview must be confirmed before execution') {
    super(message);
    this.name = 'TaskUnconfirmedError';
  }
}

export class AgentBusyError extends Error {
  public readonly code = 'AGENT_BUSY';
  public readonly statusCode = 409;

  constructor(agentId: string, details?: string) {
    super(`Agent '${agentId}' is currently busy${details ? `: ${details}` : ''}`);
    this.name = 'AgentBusyError';
  }
}

export class RepositoryNotFoundError extends Error {
  public readonly code = 'REPOSITORY_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(repositoryId: string) {
    super(`Repository '${repositoryId}' not found`);
    this.name = 'RepositoryNotFoundError';
  }
}

export class InvalidGithubRepoError extends Error {
  public readonly code = 'INVALID_GITHUB_REPO';
  public readonly statusCode = 400;

  constructor(message: string = 'Invalid GitHub repository owner/name or URL') {
    super(message);
    this.name = 'InvalidGithubRepoError';
  }
}

export class GithubRepoNotAccessibleError extends Error {
  public readonly code = 'GITHUB_REPO_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(fullName: string) {
    super(`GitHub repository '${fullName}' was not found or is not accessible`);
    this.name = 'GithubRepoNotAccessibleError';
  }
}

export class GithubAuthError extends Error {
  public readonly code = 'GITHUB_AUTH_ERROR';
  public readonly statusCode = 401;

  constructor(message: string = 'GitHub authentication failed or insufficient permissions') {
    super(message);
    this.name = 'GithubAuthError';
  }
}

export class GithubRateLimitError extends Error {
  public readonly code = 'GITHUB_RATE_LIMIT';
  public readonly statusCode = 429;
  public readonly resetAt?: string;

  constructor(resetAt?: string) {
    super(
      resetAt
        ? `GitHub API rate limit exceeded. Resets at ${resetAt}.`
        : 'GitHub API rate limit exceeded. Please try again later.'
    );
    this.name = 'GithubRateLimitError';
    this.resetAt = resetAt;
  }
}

export class GithubNetworkError extends Error {
  public readonly code = 'GITHUB_NETWORK_ERROR';
  public readonly statusCode = 502;

  constructor(message: string = 'Failed to reach GitHub API') {
    super(message);
    this.name = 'GithubNetworkError';
  }
}

export class GithubIssueNotFoundError extends Error {
  public readonly code = 'GITHUB_ISSUE_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(fullName: string, issueNumber: number) {
    super(`Issue #${issueNumber} not found in repository '${fullName}'`);
    this.name = 'GithubIssueNotFoundError';
  }
}




