import { defineConfig } from 'vitest/config';

/**
 * The MCP package contains backend-only tests. Keep the repository-level
 * PostCSS/Tailwind UI pipeline out of this workspace's Vitest runtime.
 */
export default defineConfig({
  css: {
    postcss: { plugins: [] },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
