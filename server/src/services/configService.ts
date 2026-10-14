import {
  AppConfigSchema,
  UpdateAppConfigSchema,
  sanitizeConfig,
  type AppConfig,
  type PublicAppConfig
} from '@creature/shared';
import type { IConfigRepository } from '../repositories/interfaces.js';

export class ConfigService {
  constructor(private readonly configRepo: IConfigRepository) {}

  public async getRawConfig(): Promise<AppConfig> {
    return this.configRepo.getConfig();
  }

  public async getPublicConfig(): Promise<PublicAppConfig> {
    const config = await this.configRepo.getConfig();
    return sanitizeConfig(config);
  }

  public async updateConfig(updates: unknown): Promise<PublicAppConfig> {
    // Strict validation of the partial update payload
    // If invalid, this throws a ZodError before touching the repository, preserving last valid state
    const validatedUpdates = UpdateAppConfigSchema.parse(updates);

    const currentConfig = await this.configRepo.getConfig();

    const merged: AppConfig = {
      ...currentConfig,
      ...(validatedUpdates.officeName !== undefined
        ? { officeName: validatedUpdates.officeName }
        : {}),
      ...(validatedUpdates.allowedWorkspaceRoots !== undefined
        ? { allowedWorkspaceRoots: validatedUpdates.allowedWorkspaceRoots }
        : {}),
      ...(validatedUpdates.maxConcurrentProcesses !== undefined
        ? { maxConcurrentProcesses: validatedUpdates.maxConcurrentProcesses }
        : {}),
      ...(validatedUpdates.terminalBufferMaxLines !== undefined
        ? { terminalBufferMaxLines: validatedUpdates.terminalBufferMaxLines }
        : {}),
      ...(validatedUpdates.defaultAgentModel !== undefined
        ? { defaultAgentModel: validatedUpdates.defaultAgentModel }
        : {}),
      ...(validatedUpdates.githubToken !== undefined
        ? { githubToken: validatedUpdates.githubToken ? validatedUpdates.githubToken : undefined }
        : {}),
      updatedAt: new Date().toISOString()
    };

    const validatedFull = AppConfigSchema.parse(merged);
    const saved = await this.configRepo.saveConfig(validatedFull);

    return sanitizeConfig(saved);
  }
}

