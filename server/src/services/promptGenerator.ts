export interface GenerateTaskPromptParams {
  title: string;
  description?: string;
  workspacePath: string;
  repositoryName?: string | null;
}

/**
 * Generates a deterministic prompt snapshot containing the task title,
 * objective/description, workspace context, and standardized safety instructions.
 * All task input text remains strictly data.
 */
export function generateTaskPrompt(params: GenerateTaskPromptParams): string {
  const title = params.title.trim();
  const description =
    params.description && params.description.trim().length > 0
      ? params.description.trim()
      : 'No additional description provided.';

  const lines: string[] = [
    `# Task: ${title}`,
    '',
    '## Objective',
    description,
    '',
    '## Workspace Context',
    `- Workspace Root: ${params.workspacePath}`,
    ...(params.repositoryName ? [`- Repository: ${params.repositoryName}`] : []),
    '',
    '## Safety & Execution Instructions',
    '1. Do not modify or execute files outside the designated workspace root.',
    '2. Do not delete git repositories, secrets, or system configuration files.',
    '3. Strictly adhere to standard project build and test commands.',
    '4. Verify all edits and maintain documentation integrity.'
  ];

  return lines.join('\n');
}

