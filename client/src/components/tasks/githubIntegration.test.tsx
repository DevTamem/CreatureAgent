// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TaskBoardView } from './TaskBoardView.js';
import type {
  Agent,
  Task,
  WorkspaceRepository,
  PaginatedGithubIssues,
  PaginatedGithubPullRequests,
  ImportGithubIssueResponse
} from '@creature/shared';

beforeEach(() => {
  if (typeof HTMLDialogElement !== 'undefined') {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
  }
});

const mockAgent: Agent = {
  id: 'agent-fox-1',
  name: 'Rusty Fox',
  role: 'Backend Engineer',
  speciesId: 'species-fox',
  appearanceId: 'amber',
  status: 'idle',
  processStatus: 'stopped',
  deskId: 'desk-1',
  profileId: 'mock',
  workspace: './workspaces/office-engine',
  repositoryId: null,
  currentTaskId: null,
  currentSessionId: null,
  startedAt: null,
  stoppedAt: null,
  exitCode: null,
  terminationSignal: null,
  waitingReason: null,
  lastError: null,
  metadata: {},
  version: 1,
  archivedAt: null,
  createdAt: '2026-10-28T10:00:00.000Z',
  updatedAt: '2026-10-28T10:00:00.000Z'
};

describe('TaskBoardView Optional GitHub Integration (P15.1 - P15.4)', () => {
  it('allows connecting a repository, switching between independent Issues and PR views, and importing an issue through the reviewed prompt confirmation gate', async () => {
    const now = '2026-10-28T12:00:00.000Z';
    const repo: WorkspaceRepository = {
      id: 'repo-1',
      name: 'office-engine',
      path: './workspaces/office-engine',
      owner: 'creature-labs',
      repoName: 'office-engine',
      fullName: 'creature-labs/office-engine',
      htmlUrl: 'https://github.com/creature-labs/office-engine',
      description: 'Mock office repo',
      defaultBranch: 'main',
      isPrivate: false,
      providerMode: 'mock',
      verifiedAt: now,
      createdAt: now,
      updatedAt: now
    };

    const issuesResponse: PaginatedGithubIssues = {
      repositoryId: repo.id,
      fullName: 'creature-labs/office-engine',
      items: [
        {
          id: '1002',
          number: 102,
          title: 'Add keyboard shortcut legend to 3D HUD',
          body: 'Untrusted snippet: `rm -rf /` $(whoami)',
          labels: ['enhancement', '3d-world'],
          author: 'pixel-owl',
          url: 'https://github.com/creature-labs/office-engine/issues/102',
          state: 'open',
          createdAt: now,
          updatedAt: now
        }
      ],
      page: 1,
      perPage: 5,
      hasNextPage: false,
      cached: false,
      fetchedAt: now
    };

    const pullsResponse: PaginatedGithubPullRequests = {
      repositoryId: repo.id,
      fullName: 'creature-labs/office-engine',
      items: [
        {
          id: '2001',
          number: 201,
          title: 'feat: upgrade Rapier physics stepping',
          body: 'Improves collider stability',
          state: 'open',
          draft: false,
          author: 'capy-dev',
          url: 'https://github.com/creature-labs/office-engine/pull/201',
          headRef: 'feat/rapier-stepping',
          baseRef: 'main',
          labels: ['physics'],
          createdAt: now,
          updatedAt: now
        }
      ],
      page: 1,
      perPage: 5,
      hasNextPage: false,
      cached: false,
      fetchedAt: now
    };

    const importedTask: Task = {
      id: 'task-gh-102',
      title: '[GH #102] Add keyboard shortcut legend to 3D HUD',
      description: 'Imported from GitHub Issue #102',
      status: 'pending',
      assignedAgentId: mockAgent.id,
      repositoryId: repo.id,
      externalIssueId: '1002',
      issueNumber: 102,
      issueUrl: 'https://github.com/creature-labs/office-engine/issues/102',
      promptSnapshot: null,
      previewConfirmedAt: null,
      startedAt: null,
      completedAt: null,
      resultMetadata: null,
      createdAt: now,
      updatedAt: now
    };

    const importResponse: ImportGithubIssueResponse = {
      task: importedTask,
      promptPreview: {
        taskId: importedTask.id,
        prompt:
          '# Task: [GH #102] Add keyboard shortcut legend to 3D HUD\n- Source Issue: #102 (ID: 1002)\n- Workspace Root: ./workspaces/office-engine',
        previewGeneratedAt: now
      },
      workspacePath: './workspaces/office-engine',
      issue: issuesResponse.items[0]
    };

    const onConnectRepository = vi.fn().mockResolvedValue(repo);
    const onListIssues = vi.fn().mockResolvedValue(issuesResponse);
    const onListPullRequests = vi.fn().mockResolvedValue(pullsResponse);
    const onImportIssue = vi.fn().mockResolvedValue(importResponse);
    const onConfirmPrompt = vi.fn().mockResolvedValue({
      ...importedTask,
      promptSnapshot: importResponse.promptPreview.prompt,
      previewConfirmedAt: now
    });

    function Wrapper() {
      const [tasks, setTasks] = React.useState<Task[]>([]);
      const [repos, setRepos] = React.useState<WorkspaceRepository[]>([]);
      return (
        <TaskBoardView
          tasks={tasks}
          agents={[mockAgent]}
          repositories={repos}
          onCreateTask={vi.fn()}
          onAssignTask={vi.fn()}
          onPreviewPrompt={vi.fn()}
          onConfirmPrompt={async (taskId, snapshot) => {
            const confirmed = await onConfirmPrompt(taskId, snapshot);
            setTasks((prev) => prev.map((t) => (t.id === taskId ? confirmed : t)));
            return confirmed;
          }}
          onExecuteTask={vi.fn()}
          onCancelTask={vi.fn()}
          onRetryTask={vi.fn()}
          onListAttempts={vi.fn().mockResolvedValue([])}
          onOpenTerminal={vi.fn()}
          onConnectRepository={async (input) => {
            const connected = await onConnectRepository(input);
            setRepos([connected]);
            return connected;
          }}
          onListIssues={onListIssues}
          onListPullRequests={onListPullRequests}
          onImportIssue={async (repoId, issueNum, opts) => {
            const res = await onImportIssue(repoId, issueNum, opts);
            setTasks([res.task]);
            return res;
          }}
        />
      );
    }

    render(<Wrapper />);

    // Open optional GitHub integration modal
    fireEvent.click(screen.getByTestId('open-github-modal-btn'));
    expect(screen.getByTestId('github-integration-modal')).toBeTruthy();

    // Connect repository
    fireEvent.change(screen.getByTestId('github-repo-input'), {
      target: { value: 'creature-labs/office-engine' }
    });
    fireEvent.click(screen.getByTestId('github-connect-btn'));

    await waitFor(() => {
      expect(onConnectRepository).toHaveBeenCalledWith({
        repoInput: 'creature-labs/office-engine',
        providerMode: 'mock'
      });
      expect(screen.getByTestId('github-issue-card-102')).toBeTruthy();
    });

    // Switch to independent Pull Requests view (P15.3)
    fireEvent.click(screen.getByTestId('github-tab-pulls'));
    await waitFor(() => {
      expect(onListPullRequests).toHaveBeenCalled();
      expect(screen.getByTestId('github-pr-card-201')).toBeTruthy();
      expect(screen.getByTestId('github-pr-branches-201').textContent).toContain(
        'feat/rapier-stepping → main'
      );
    });

    // Switch back to Issues view and select Issue #102 for import (P15.4)
    fireEvent.click(screen.getByTestId('github-tab-issues'));
    await waitFor(() => {
      expect(screen.getByTestId('github-select-issue-btn-102')).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId('github-select-issue-btn-102'));

    // Verify untrusted content warning and workspace preview are displayed
    expect(screen.getByTestId('github-import-review-box')).toBeTruthy();
    expect(screen.getByTestId('github-untrusted-warning').textContent).toContain(
      'Untrusted Content Boundary'
    );
    expect(screen.getByTestId('github-import-workspace-preview').textContent).toContain(
      './workspaces/office-engine'
    );

    // Import issue -> opens Prompt Preview & Confirmation Safety Gate modal
    fireEvent.click(screen.getByTestId('github-confirm-import-btn'));
    await waitFor(() => {
      expect(onImportIssue).toHaveBeenCalledWith('repo-1', 102, {
        assignedAgentId: 'agent-fox-1'
      });
      expect(screen.getByTestId('prompt-preview-modal')).toBeTruthy();
    });

    // Confirm button is disabled until explicit confirmation checkbox is checked
    const confirmBtn = screen.getByTestId('confirm-prompt-btn') as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('prompt-confirm-checkbox'));
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(onConfirmPrompt).toHaveBeenCalled();
    });

    // Verify the task card on the Task Board retains the GitHub issue badge and URL
    expect(screen.getByTestId('task-issue-badge-task-gh-102').textContent).toContain(
      'Issue #102 (ID: 1002)'
    );
    expect(screen.getByTestId('task-issue-link-task-gh-102').getAttribute('href')).toBe(
      'https://github.com/creature-labs/office-engine/issues/102'
    );
  });
});

