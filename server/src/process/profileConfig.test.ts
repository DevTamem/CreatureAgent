import { describe, it, expect } from 'vitest';
import path from 'node:path';
import {
  ANTIGRAVITY_PROFILE,
  getProfileConfig,
  resolveProfileExecutable,
  filterProfileEnv
} from './profileConfig.js';
import {
  InvalidExecutableError,
  InvalidProfileError,
  ExecutableNotFoundError
} from '../domain/errors.js';
import type { ApprovedProfileId } from '@creature/shared';

describe('Profile Config & Allowlist (P06.1 & P06.2)', () => {
  describe('P06.1 Profile Spec Verification', () => {
    it('verifies Antigravity profile specification constants', () => {
      expect(ANTIGRAVITY_PROFILE.id).toBe('antigravity');
      expect(ANTIGRAVITY_PROFILE.name).toBe('Antigravity CLI');
      expect(ANTIGRAVITY_PROFILE.version).toBe('1.4.0');
      expect(ANTIGRAVITY_PROFILE.executableNames).toContain('agy.exe');
      expect(ANTIGRAVITY_PROFILE.executableNames).toContain('agy');
      expect(ANTIGRAVITY_PROFILE.capabilities.interactive).toBe(true);
      expect(ANTIGRAVITY_PROFILE.capabilities.supportsPty).toBe(true);
      expect(ANTIGRAVITY_PROFILE.capabilities.canResize).toBe(true);
      expect(ANTIGRAVITY_PROFILE.envAllowlist).toContain('PATH');
      expect(ANTIGRAVITY_PROFILE.envAllowlist).toContain('GEMINI_API_KEY');
      expect(ANTIGRAVITY_PROFILE.envAllowlist).toContain('ANTIGRAVITY_API_KEY');
    });

    it('maps gemini-cli alias to Antigravity profile', () => {
      const profile = getProfileConfig('gemini-cli');
      expect(profile.id).toBe('antigravity');
      expect(profile.name).toBe('Antigravity CLI');
    });
  });

  describe('P06.2 Allowlisted Config & Security', () => {
    it('rejects unknown profile ID with InvalidProfileError', () => {
      expect(() => getProfileConfig('unknown-cli' as ApprovedProfileId)).toThrow(
        InvalidProfileError
      );
    });

    it('rejects unapproved custom executable names with InvalidExecutableError', () => {
      expect(() =>
        resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
          customExecutablePath: 'C:\\Windows\\System32\\cmd.exe',
          platform: 'win32'
        })
      ).toThrow(InvalidExecutableError);

      expect(() =>
        resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
          customExecutablePath: '/bin/bash',
          platform: 'linux'
        })
      ).toThrow(InvalidExecutableError);
    });

    it('rejects non-existent custom executable path with ExecutableNotFoundError', () => {
      expect(() =>
        resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
          customExecutablePath: 'C:\\nonexistent\\path\\agy.exe',
          platform: 'win32',
          fileExists: () => false
        })
      ).toThrow(ExecutableNotFoundError);

      expect(() =>
        resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
          customExecutablePath: '/nonexistent/path/agy',
          platform: 'linux',
          fileExists: () => false
        })
      ).toThrow(ExecutableNotFoundError);
    });

    it('resolves valid custom executable path when it matches approved name and exists', () => {
      const customWin = 'C:\\tools\\agy\\agy.exe';
      const resolvedWin = resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
        customExecutablePath: customWin,
        platform: 'win32',
        fileExists: (p) => p === customWin
      });
      expect(resolvedWin).toBe(customWin);

      const customPosix = '/usr/local/bin/agy';
      const resolvedPosix = resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
        customExecutablePath: customPosix,
        platform: 'linux',
        fileExists: (p) => p === customPosix
      });
      expect(resolvedPosix).toBe(customPosix);
    });

    it('resolves executable from standard locations when present', () => {
      const fakeLocal = 'C:\\Users\\test\\AppData\\Local';
      const expectedAgy = path.join(fakeLocal, 'agy', 'bin', 'agy.exe');

      const resolved = resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
        platform: 'win32',
        env: { LOCALAPPDATA: fakeLocal },
        fileExists: (p) => p === expectedAgy
      });
      expect(resolved).toBe(expectedAgy);
    });

    it('resolves executable from system PATH', () => {
      const fakeDir = 'C:\\custom\\bin';
      const fakePath = `${fakeDir};C:\\other`;
      const expected = path.join(fakeDir, 'agy.exe');

      const resolved = resolveProfileExecutable(ANTIGRAVITY_PROFILE, {
        platform: 'win32',
        env: { PATH: fakePath },
        fileExists: (p) => p === expected
      });
      expect(resolved).toBe(expected);
    });

    it('constructs safe argument arrays without shell concatenation', () => {
      const args = ANTIGRAVITY_PROFILE.buildArgs({
        workspacePath: 'C:\\workspaces\\demo',
        prompt: 'Fix the bug in main.ts',
        mode: 'auto',
        model: 'gemini-2.5-pro'
      });

      expect(args).toEqual([
        '--add-dir',
        'C:\\workspaces\\demo',
        '--mode',
        'auto',
        '--model',
        'gemini-2.5-pro',
        '--prompt-interactive',
        'Fix the bug in main.ts'
      ]);
    });

    it('rejects illegal shell metacharacters in extraArgs to prevent command injection', () => {
      expect(() =>
        ANTIGRAVITY_PROFILE.buildArgs({
          workspacePath: 'C:\\workspaces\\demo',
          extraArgs: ['--verbose', '; rm -rf /']
        })
      ).toThrow(InvalidExecutableError);
    });

    it('filters environment variables strictly to allowlisted keys, stripping secrets', () => {
      const dirtyEnv: NodeJS.ProcessEnv = {
        PATH: 'C:\\tools;C:\\bin',
        SYSTEMROOT: 'C:\\Windows',
        DATABASE_SECRET_KEY: 'super-secret-pw',
        SESSION_TOKEN: 'session-jwt-12345',
        STRIPE_SECRET: 'sk_test_12345',
        GEMINI_API_KEY: 'valid-gemini-key'
      };

      const cleanEnv = filterProfileEnv(ANTIGRAVITY_PROFILE, dirtyEnv);

      expect(cleanEnv['PATH']).toBe('C:\\tools;C:\\bin');
      expect(cleanEnv['SYSTEMROOT']).toBe('C:\\Windows');
      expect(cleanEnv['GEMINI_API_KEY']).toBe('valid-gemini-key');
      expect(cleanEnv['DATABASE_SECRET_KEY']).toBeUndefined();
      expect(cleanEnv['SESSION_TOKEN']).toBeUndefined();
      expect(cleanEnv['STRIPE_SECRET']).toBeUndefined();
    });

    it('preserves allowlisted Windows environment variables with mixed-case names', () => {
      const windowsEnv: NodeJS.ProcessEnv = {
        Path: 'C:\\Windows\\System32',
        SystemRoot: 'C:\\Windows',
        LOCALAPPDATA: 'C:\\Users\\test\\AppData\\Local',
        USERPROFILE: 'C:\\Users\\test'
      };

      const cleanEnv = filterProfileEnv(ANTIGRAVITY_PROFILE, windowsEnv);

      expect(cleanEnv['Path']).toBe('C:\\Windows\\System32');
      expect(cleanEnv['SystemRoot']).toBe('C:\\Windows');
      expect(cleanEnv['LOCALAPPDATA']).toBe('C:\\Users\\test\\AppData\\Local');
      expect(cleanEnv['USERPROFILE']).toBe('C:\\Users\\test');
    });
  });
});

