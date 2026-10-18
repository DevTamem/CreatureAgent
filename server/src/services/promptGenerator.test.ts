import { describe, it, expect } from 'vitest';
import { generateTaskPrompt } from './promptGenerator.js';

describe('Prompt Generator (P07.3)', () => {
  it('generates a deterministic prompt snapshot with workspace and instructions', () => {
    const params = {
      title: 'Fix issue #42',
      description: 'Resolve buffer overflow in terminal parser',
      workspacePath: 'C:/projects/creature-agent/workspaces/agent-1',
      repositoryName: 'creature-agent'
    };

    const prompt1 = generateTaskPrompt(params);
    const prompt2 = generateTaskPrompt(params);

    expect(prompt1).toBe(prompt2);
    expect(prompt1).toContain('# Task: Fix issue #42');
    expect(prompt1).toContain('Resolve buffer overflow in terminal parser');
    expect(prompt1).toContain('- Workspace Root: C:/projects/creature-agent/workspaces/agent-1');
    expect(prompt1).toContain('- Repository: creature-agent');
    expect(prompt1).toContain('Safety & Execution Instructions');
  });

  it('keeps special characters, shell tokens, quotes and unicode as pure data', () => {
    const maliciousInput = {
      title: 'Test `rm -rf /` & "hello" $PATH $(whoami) ; echo \'pwnd\' > /tmp/out',
      description: 'Multiline:\n1. Check `test`\n2. Run `npm test -- --grep "foo & bar"`\n3. Emoji: 🚀✨\n4. Slash \\ and backticks ``',
      workspacePath: './workspaces/safe-space'
    };

    const prompt = generateTaskPrompt(maliciousInput);

    // Exact string preserved as data
    expect(prompt).toContain(maliciousInput.title);
    expect(prompt).toContain('Test `rm -rf /` & "hello" $PATH $(whoami) ; echo \'pwnd\' > /tmp/out');
    expect(prompt).toContain('Run `npm test -- --grep "foo & bar"`');
    expect(prompt).toContain('Emoji: 🚀✨');
    expect(prompt).toContain('Slash \\ and backticks ``');
  });

  it('handles empty or missing optional description and repository', () => {
    const prompt = generateTaskPrompt({
      title: 'Clean workspace',
      workspacePath: './workspaces/default'
    });

    expect(prompt).toContain('# Task: Clean workspace');
    expect(prompt).toContain('No additional description provided.');
    expect(prompt).toContain('- Workspace Root: ./workspaces/default');
    expect(prompt).not.toContain('- Repository:');
  });
});

