import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    pool: 'forks',
    include: ['**/*.test.ts', '**/*.test.tsx'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/build/**']
  },
  resolve: {
    alias: {
      '@creature/shared': path.resolve(import.meta.dirname, './shared/src/index.ts')
    }
  }
});

