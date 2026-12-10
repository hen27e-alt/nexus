import { defineConfig } from 'vitest/config';

/**
 * NEXUS SERVER tests are backend-only. Do not inherit the repository-root
 * PostCSS/Tailwind pipeline: loading UI build plugins here makes server tests
 * fail when the server workspace intentionally has no Tailwind dependency.
 */
export default defineConfig({
  css: {
    postcss: {
      plugins: [],
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
