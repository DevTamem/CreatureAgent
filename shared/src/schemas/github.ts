import { z } from 'zod';
import { AgentIdSchema, IdSchema } from './id.js';
import { IsoDateTimeSchema } from './timestamp.js';
import { TaskPromptPreviewResponseSchema, TaskSchema } from './task.js';

export const GithubProviderModeSchema = z.enum(['mock', 'github']);
export type GithubProviderMode = z.infer<typeof GithubProviderModeSchema>;

export interface ParsedGithubRepoRef {
  owner: string;
  repo: string;
  fullName: string;
  htmlUrl: string;
}

const GITHUB_OWNER_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const GITHUB_REPO_REGEX = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Validates and normalizes either an `owner/name` repository identifier
 * or a `https://github.com/owner/name` URL.
 * Rejects invalid hosts, credentials in URLs, extra path segments, traversal, or unsafe characters.
 */
export function parseGithubRepoInput(rawInput: string): ParsedGithubRepoRef | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 300) return null;
  if (trimmed.includes('\0') || /\s/.test(trimmed)) return null;

  let owner = '';
  let repo = '';

  if (trimmed.includes('://') || trimmed.startsWith('http') || trimmed.startsWith('git@')) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return null;
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return null;
    }
    if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) {
      return null;
    }

    const host = parsedUrl.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      return null;
    }

    const segments = parsedUrl.pathname
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter((s) => s.length > 0);
    if (segments.length !== 2) {
      return null;
    }

    owner = segments[0];
    repo = segments[1].replace(/\.git$/i, '');
  } else {
    const cleaned = trimmed.replace(/^\/+|\/+$/g, '');
    const segments = cleaned.split('/');
    if (segments.length !== 2) {
      return null;
    }
    owner = segments[0];
    repo = segments[1].replace(/\.git$/i, '');
  }

  if (!owner || !repo) return null;
  if (owner.includes('--')) return null;
  if (!GITHUB_OWNER_REGEX.test(owner)) return null;
  if (repo === '.' || repo === '..' || !GITHUB_REPO_REGEX.test(repo)) return null;

  const fullName = `${owner}/${repo}`;
  return {
    owner,
    repo,
    fullName,
    htmlUrl: `https://github.com/${fullName}`
  };
}

export const CreateGithubRepositorySchema = z
  .object({
    repoInput: z
      .string()
      .trim()
      .min(1, 'Repository owner/name or GitHub URL is required')
      .max(300)
      .refine((val) => parseGithubRepoInput(val) !== null, {
        message: 'Must be a valid GitHub owner/name (e.g. octocat/hello-world) or https://github.com/owner/name URL'
      }),
    path: z.string().trim().min(1).optional(),
    providerMode: GithubProviderModeSchema.optional().default('mock')
  })
  .strict();

export type CreateGithubRepositoryDto = z.input<typeof CreateGithubRepositorySchema>;
export type CreateGithubRepositoryPayload = z.output<typeof CreateGithubRepositorySchema>;

export const GithubIssueStateSchema = z.enum(['open', 'closed']);
export type GithubIssueState = z.infer<typeof GithubIssueStateSchema>;

export const GithubIssueSchema = z
  .object({
    id: z.string().trim().min(1),
    number: z.number().int().positive(),
    title: z.string().trim().min(1),
    body: z.string().default(''),
    labels: z.array(z.string()).default([]),
    author: z.string().trim().min(1),
    url: z.string().url(),
    state: GithubIssueStateSchema,
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema
  })
  .strict();

export type GithubIssue = z.infer<typeof GithubIssueSchema>;

export const GithubPullRequestStateSchema = z.enum(['open', 'closed', 'merged']);
export type GithubPullRequestState = z.infer<typeof GithubPullRequestStateSchema>;

export const GithubPullRequestSchema = z
  .object({
    id: z.string().trim().min(1),
    number: z.number().int().positive(),
    title: z.string().trim().min(1),
    body: z.string().default(''),
    state: GithubPullRequestStateSchema,
    draft: z.boolean().default(false),
    author: z.string().trim().min(1),
    url: z.string().url(),
    headRef: z.string().trim().min(1),
    baseRef: z.string().trim().min(1),
    labels: z.array(z.string()).default([]),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema
  })
  .strict();

export type GithubPullRequest = z.infer<typeof GithubPullRequestSchema>;

export const GithubPaginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).optional().default(1),
    perPage: z.coerce.number().int().min(1).max(100).optional().default(20),
    refresh: z
      .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
      .optional()
      .transform((val) => val === true || val === 'true' || val === '1')
      .default(false)
  })
  .strict();

export type GithubPaginationQuery = z.output<typeof GithubPaginationQuerySchema>;

export const PaginatedGithubIssuesSchema = z
  .object({
    repositoryId: IdSchema,
    fullName: z.string().min(1),
    items: z.array(GithubIssueSchema),
    page: z.number().int().min(1),
    perPage: z.number().int().min(1).max(100),
    hasNextPage: z.boolean(),
    cached: z.boolean(),
    fetchedAt: IsoDateTimeSchema
  })
  .strict();

export type PaginatedGithubIssues = z.infer<typeof PaginatedGithubIssuesSchema>;

export const PaginatedGithubPullRequestsSchema = z
  .object({
    repositoryId: IdSchema,
    fullName: z.string().min(1),
    items: z.array(GithubPullRequestSchema),
    page: z.number().int().min(1),
    perPage: z.number().int().min(1).max(100),
    hasNextPage: z.boolean(),
    cached: z.boolean(),
    fetchedAt: IsoDateTimeSchema
  })
  .strict();

export type PaginatedGithubPullRequests = z.infer<typeof PaginatedGithubPullRequestsSchema>;

export const ImportGithubIssueSchema = z
  .object({
    assignedAgentId: AgentIdSchema.nullable().optional()
  })
  .strict();

export type ImportGithubIssueDto = z.infer<typeof ImportGithubIssueSchema>;

export const ImportGithubIssueResponseSchema = z
  .object({
    task: TaskSchema,
    promptPreview: TaskPromptPreviewResponseSchema,
    workspacePath: z.string().min(1),
    issue: GithubIssueSchema
  })
  .strict();

export type ImportGithubIssueResponse = z.infer<typeof ImportGithubIssueResponseSchema>;

