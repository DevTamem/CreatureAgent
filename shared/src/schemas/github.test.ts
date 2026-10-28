import { describe, it, expect } from 'vitest';
import {
  CreateGithubRepositorySchema,
  GithubIssueSchema,
  GithubPaginationQuerySchema,
  GithubPullRequestSchema,
  parseGithubRepoInput
} from './github.js';

describe('GitHub Schemas & Repo Input Validation (P15.1 - P15.3)', () => {
  it('accepts valid owner/name and GitHub URLs and normalizes metadata', () => {
    expect(parseGithubRepoInput('octocat/Hello-World')).toEqual({
      owner: 'octocat',
      repo: 'Hello-World',
      fullName: 'octocat/Hello-World',
      htmlUrl: 'https://github.com/octocat/Hello-World'
    });

    expect(parseGithubRepoInput('https://github.com/octocat/Hello-World.git')).toEqual({
      owner: 'octocat',
      repo: 'Hello-World',
      fullName: 'octocat/Hello-World',
      htmlUrl: 'https://github.com/octocat/Hello-World'
    });

    expect(parseGithubRepoInput('https://www.github.com/my-org/creature_office.js/')).toEqual({
      owner: 'my-org',
      repo: 'creature_office.js',
      fullName: 'my-org/creature_office.js',
      htmlUrl: 'https://github.com/my-org/creature_office.js'
    });

    const parsedDto = CreateGithubRepositorySchema.parse({
      repoInput: '  https://github.com/octocat/Spoon-Knife  '
    });
    expect(parsedDto.repoInput).toBe('https://github.com/octocat/Spoon-Knife');
    expect(parsedDto.providerMode).toBe('mock');
  });

  it('rejects invalid owner/name, non-GitHub URLs, credentials in URLs, and traversal attempts', () => {
    const invalidInputs = [
      '',
      '   ',
      'only-owner',
      '/missing-owner',
      'missing-repo/',
      'owner/repo/extra',
      'owner/..',
      'owner/.',
      '-bad-owner/repo',
      'bad--owner/repo',
      'owner/repo with spaces',
      'owner/repo;rm -rf',
      'https://gitlab.com/octocat/Hello-World',
      'https://evil.example.com/github.com/octocat/Hello-World',
      'https://ghp_secret@github.com/octocat/Hello-World',
      'https://github.com/octocat/Hello-World?tab=issues',
      'javascript:alert(1)'
    ];

    for (const input of invalidInputs) {
      expect(parseGithubRepoInput(input)).toBeNull();
      expect(CreateGithubRepositorySchema.safeParse({ repoInput: input }).success).toBe(false);
    }
  });

  it('enforces strict schema on normalized GithubIssue and GithubPullRequest (rejecting raw provider objects)', () => {
    const now = new Date().toISOString();
    const validIssue = {
      id: '1001',
      number: 42,
      title: 'Normalize issue payload',
      body: 'Body text',
      labels: ['bug'],
      author: 'octocat',
      url: 'https://github.com/octocat/repo/issues/42',
      state: 'open',
      createdAt: now,
      updatedAt: now
    };
    expect(GithubIssueSchema.parse(validIssue).number).toBe(42);
    expect(
      GithubIssueSchema.safeParse({
        ...validIssue,
        raw_user_object: { site_admin: true }
      }).success
    ).toBe(false);

    const validPr = {
      id: '2001',
      number: 99,
      title: 'Normalize PR payload',
      body: 'PR description',
      state: 'open',
      draft: false,
      author: 'octocat',
      url: 'https://github.com/octocat/repo/pull/99',
      headRef: 'feat/branch',
      baseRef: 'main',
      labels: ['enhancement'],
      createdAt: now,
      updatedAt: now
    };
    expect(GithubPullRequestSchema.parse(validPr).headRef).toBe('feat/branch');
    expect(
      GithubPullRequestSchema.safeParse({
        ...validPr,
        _links: { self: 'https://api.github.com' }
      }).success
    ).toBe(false);
  });

  it('coerces pagination and refresh query parameters cleanly', () => {
    const query = GithubPaginationQuerySchema.parse({
      page: '2',
      perPage: '15',
      refresh: 'true'
    });
    expect(query).toEqual({
      page: 2,
      perPage: 15,
      refresh: true
    });
  });
});

