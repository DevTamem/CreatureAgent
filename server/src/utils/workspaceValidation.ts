import fs from 'node:fs';
import path from 'node:path';

export class InvalidWorkspaceError extends Error {
  public readonly code = 'INVALID_WORKSPACE';
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'InvalidWorkspaceError';
  }
}

export interface WorkspaceValidationResult {
  valid: boolean;
  resolvedPath: string;
  error?: string;
}

/**
 * Validates that a workspace path resolves within one of the allowed workspace roots.
 * Guards against directory traversal attacks (e.g., ../../) and unauthorized paths.
 */
export function validateWorkspacePath(
  workspacePath: string,
  allowedRoots: string[]
): WorkspaceValidationResult {
  if (!workspacePath || typeof workspacePath !== 'string' || workspacePath.trim().length === 0) {
    return {
      valid: false,
      resolvedPath: '',
      error: 'Workspace path cannot be empty'
    };
  }

  if (workspacePath.includes('\0')) {
    return {
      valid: false,
      resolvedPath: '',
      error: 'Workspace path cannot contain null bytes'
    };
  }

  if (!allowedRoots || allowedRoots.length === 0) {
    return {
      valid: false,
      resolvedPath: '',
      error: 'No allowed workspace roots are configured'
    };
  }

  // Resolve to absolute canonical-style path
  const resolvedWorkspace = path.resolve(workspacePath.trim());

  for (const root of allowedRoots) {
    if (!root || typeof root !== 'string' || root.trim().length === 0) {
      continue;
    }

    const resolvedRoot = path.resolve(root.trim());

    // Check if resolved workspace matches or is within resolved root with path separator boundary
    if (
      resolvedWorkspace === resolvedRoot ||
      resolvedWorkspace.startsWith(resolvedRoot + path.sep)
    ) {
      if (fs.existsSync(resolvedWorkspace) && fs.existsSync(resolvedRoot)) {
        try {
          const canonicalWorkspace = fs.realpathSync(resolvedWorkspace);
          const canonicalRoot = fs.realpathSync(resolvedRoot);
          if (
            canonicalWorkspace !== canonicalRoot &&
            !canonicalWorkspace.startsWith(canonicalRoot + path.sep)
          ) {
            continue;
          }
        } catch {
          continue;
        }
      }
      return {
        valid: true,
        resolvedPath: resolvedWorkspace
      };
    }
  }

  return {
    valid: false,
    resolvedPath: resolvedWorkspace,
    error: `Workspace path '${workspacePath}' resolves outside allowed workspace roots (${allowedRoots.join(', ')})`
  };
}

export function assertWorkspaceAllowed(
  workspacePath: string,
  allowedRoots: string[]
): string {
  const result = validateWorkspacePath(workspacePath, allowedRoots);
  if (!result.valid) {
    throw new InvalidWorkspaceError(result.error || 'Invalid workspace path');
  }
  return result.resolvedPath;
}

