import { describe, it, expect } from 'vitest';
import {
  AppConfigSchema,
  PublicAppConfigSchema,
  UpdateAppConfigSchema,
  sanitizeConfig
} from './config.js';

describe('AppConfig schemas and sanitization', () => {
  it('provides safe defaults for AppConfig', () => {
    const config = AppConfigSchema.parse({});
    expect(config.schemaVersion).toBe(1);
    expect(config.officeName).toBe('AI Creature Office');
    expect(config.allowedWorkspaceRoots).toEqual(['./workspaces']);
    expect(config.maxConcurrentProcesses).toBe(4);
    expect(config.terminalBufferMaxLines).toBe(1000);
    expect(config.defaultAgentModel).toBe('mock');
    expect(config.githubToken).toBeUndefined();
  });

  it('sanitizes config by masking/omitting sensitive tokens', () => {
    const secretConfig = AppConfigSchema.parse({
      githubToken: 'ghp_secret_access_token_1234567890'
    });

    const publicConfig = sanitizeConfig(secretConfig);

    expect(publicConfig.hasGithubToken).toBe(true);
    expect((publicConfig as Record<string, unknown>).githubToken).toBeUndefined();
    expect(PublicAppConfigSchema.safeParse(publicConfig).success).toBe(true);
  });

  it('validates partial update inputs strictly', () => {
    const validUpdate = UpdateAppConfigSchema.safeParse({
      officeName: 'New Headquarters',
      maxConcurrentProcesses: 8
    });
    expect(validUpdate.success).toBe(true);

    const invalidUpdate = UpdateAppConfigSchema.safeParse({
      maxConcurrentProcesses: 999 // exceeds max 32
    });
    expect(invalidUpdate.success).toBe(false);

    const unrecognizedField = UpdateAppConfigSchema.safeParse({
      unrecognizedKey: 'malicious-data'
    });
    expect(unrecognizedField.success).toBe(false);
  });
});

