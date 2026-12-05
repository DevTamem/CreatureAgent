import fs from 'node:fs';
import path from 'node:path';
import type { ApprovedProfileId } from '@creature/shared';
import {
  InvalidExecutableError,
  InvalidProfileError,
  ExecutableNotFoundError
} from '../domain/errors.js';

export interface ProfileLaunchOptions {
  workspacePath: string;
  prompt?: string;
  mode?: 'auto' | 'plan' | 'accept-edits';
  model?: string;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  extraArgs?: string[];
}

export interface CliProfile {
  readonly id: ApprovedProfileId;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly supportedOs: readonly NodeJS.Platform[];
  readonly executableNames: readonly string[];
  readonly envAllowlist: readonly string[];
  readonly capabilities: {
    readonly interactive: boolean;
    readonly supportsPty: boolean;
    readonly canResize: boolean;
  };
  standardPaths(platform: NodeJS.Platform, env?: NodeJS.ProcessEnv): string[];
  buildArgs(options: ProfileLaunchOptions): string[];
}

const COMMON_ENV_ALLOWLIST = [
  'PATH',
  'PATHEXT',
  'SYSTEMROOT',
  'APPDATA',
  'LOCALAPPDATA',
  'USERPROFILE',
  'HOME',
  'HOMEPATH',
  'HOMEDRIVE',
  'TEMP',
  'TMP',
  'SHELL',
  'TERM',
  'COLORTERM',
  'LANG',
  'LC_ALL',
  'NODE_ENV'
] as const;

export const ANTIGRAVITY_PROFILE: CliProfile = {
  id: 'antigravity',
  name: 'Antigravity CLI',
  version: '1.4.0',
  description: 'Google Antigravity CLI for autonomous coding agents',
  supportedOs: ['win32', 'darwin', 'linux'],
  executableNames: ['agy.exe', 'agy'],
  envAllowlist: [
    ...COMMON_ENV_ALLOWLIST,
    'GEMINI_API_KEY',
    'GOOGLE_API_KEY',
    'ANTIGRAVITY_API_KEY'
  ],
  capabilities: {
    interactive: true,
    supportsPty: true,
    canResize: true
  },
  standardPaths(platform: NodeJS.Platform, env = process.env): string[] {
    const paths: string[] = [];
    if (platform === 'win32') {
      if (env.LOCALAPPDATA) {
        paths.push(path.join(env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe'));
      }
      if (env.APPDATA) {
        paths.push(path.join(env.APPDATA, 'npm', 'agy.cmd'));
      }
    } else {
      if (env.HOME) {
        paths.push(path.join(env.HOME, '.local', 'bin', 'agy'));
      }
      paths.push('/usr/local/bin/agy', '/opt/homebrew/bin/agy');
    }
    return paths;
  },
  buildArgs(options: ProfileLaunchOptions): string[] {
    const args: string[] = ['--add-dir', options.workspacePath];

    if (options.mode) {
      args.push('--mode', options.mode);
    }
    if (options.model) {
      args.push('--model', options.model);
    }
    if (options.effort) {
      args.push('--effort', options.effort);
    }
    if (options.prompt && options.prompt.trim().length > 0) {
      args.push('--prompt-interactive', options.prompt.trim());
    }

    if (options.extraArgs && options.extraArgs.length > 0) {
      for (const arg of options.extraArgs) {
        // Strict argument validation: no arbitrary shell metacharacters
        if (!/^[a-zA-Z0-9_\-./:=]+$/.test(arg)) {
          throw new InvalidExecutableError(`Illegal launch argument detected: '${arg}'`);
        }
        args.push(arg);
      }
    }

    return args;
  }
};

const PROFILES: Partial<Record<ApprovedProfileId, CliProfile>> = {
  antigravity: ANTIGRAVITY_PROFILE,
  'gemini-cli': ANTIGRAVITY_PROFILE
};

export function getProfileConfig(profileId: ApprovedProfileId): CliProfile {
  const profile = PROFILES[profileId];
  if (!profile) {
    throw new InvalidProfileError(profileId);
  }
  return profile;
}

export interface ResolveExecutableOptions {
  customExecutablePath?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  fileExists?: (filePath: string) => boolean;
}

export function resolveProfileExecutable(
  profile: CliProfile,
  options: ResolveExecutableOptions = {}
): string {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const exists = options.fileExists ?? ((p: string) => {
    try {
      return fs.existsSync(p) && fs.statSync(p).isFile();
    } catch {
      return false;
    }
  });

  // 1. If explicit custom path is given, validate that it is an approved executable name
  if (options.customExecutablePath) {
    const pathImpl = platform === 'win32' ? path.win32 : path.posix;
    const basename = pathImpl.basename(options.customExecutablePath).toLowerCase();
    const approvedNames = profile.executableNames.map((n) => n.toLowerCase());
    if (!approvedNames.includes(basename)) {
      throw new InvalidExecutableError(
        `Executable '${options.customExecutablePath}' is not approved for profile '${profile.id}'. Expected one of: ${profile.executableNames.join(', ')}`
      );
    }
    if (!exists(options.customExecutablePath)) {
      throw new ExecutableNotFoundError(options.customExecutablePath);
    }
    return options.customExecutablePath;
  }

  // 2. Check standard platform locations
  const standard = profile.standardPaths(platform, env);
  for (const stdPath of standard) {
    if (exists(stdPath)) {
      return stdPath;
    }
  }

  // 3. Search system PATH
  const rawPath = env.PATH ?? '';
  const delimiter = platform === 'win32' ? ';' : ':';
  const dirs = rawPath.split(delimiter).filter(Boolean);

  for (const dir of dirs) {
    for (const name of profile.executableNames) {
      const candidate = path.join(dir, name);
      if (exists(candidate)) {
        return candidate;
      }
    }
  }

  throw new ExecutableNotFoundError(profile.executableNames[0]);
}

export function filterProfileEnv(
  profile: CliProfile,
  sourceEnv: NodeJS.ProcessEnv = process.env
): Record<string, string> {
  const filtered: Record<string, string> = {};
  const allowlist = new Set(profile.envAllowlist.map((key) => key.toUpperCase()));

  for (const [key, value] of Object.entries(sourceEnv)) {
    if (value !== undefined && allowlist.has(key.toUpperCase())) {
      filtered[key] = value;
    }
  }

  return filtered;
}

