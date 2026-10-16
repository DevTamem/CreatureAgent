import { describe, it, expect } from 'vitest';
import path from 'node:path';
import {
  validateWorkspacePath,
  assertWorkspaceAllowed,
  InvalidWorkspaceError
} from './workspaceValidation.js';

describe('Workspace Path Validation (P03.2 & Security)', () => {
  const allowedRoots = ['./workspaces', 'C:/safe/workspaces'];

  it('allows paths within configured workspace roots', () => {
    const validRelative = validateWorkspacePath('./workspaces/agent-1', allowedRoots);
    expect(validRelative.valid).toBe(true);
    expect(validRelative.resolvedPath).toBe(path.resolve('./workspaces/agent-1'));

    const validSubdir = validateWorkspacePath('workspaces/project-a/subfolder', allowedRoots);
    expect(validSubdir.valid).toBe(true);
  });

  it('rejects directory traversal attacks attempting to escape allowed root', () => {
    const traversal = validateWorkspacePath('./workspaces/../../etc/passwd', allowedRoots);
    expect(traversal.valid).toBe(false);
    expect(traversal.error).toMatch(/resolves outside allowed workspace roots/);

    expect(() =>
      assertWorkspaceAllowed('./workspaces/../outside', allowedRoots)
    ).toThrow(InvalidWorkspaceError);
  });

  it('rejects empty or whitespace-only workspace path', () => {
    const emptyResult = validateWorkspacePath('', allowedRoots);
    expect(emptyResult.valid).toBe(false);
    expect(emptyResult.error).toMatch(/cannot be empty/);

    const whitespaceResult = validateWorkspacePath('   ', allowedRoots);
    expect(whitespaceResult.valid).toBe(false);
  });

  it('rejects paths when no allowed roots are configured', () => {
    const noRootsResult = validateWorkspacePath('./workspaces/agent-1', []);
    expect(noRootsResult.valid).toBe(false);
    expect(noRootsResult.error).toMatch(/No allowed workspace roots are configured/);
  });

  it('prevents sibling directory collision attacks (e.g. workspaces-fake)', () => {
    const siblingResult = validateWorkspacePath('./workspaces-evil', allowedRoots);
    expect(siblingResult.valid).toBe(false);
  });
});

