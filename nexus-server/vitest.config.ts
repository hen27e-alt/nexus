import { defineConfig } from 'vitest/config';

// The workspace root has a Next.js/Tailwind PostCSS configuration.
// NEXUS SERVER tests are Node-only and must not resolve browser CSS plugins.
export default defineConfig({
  css: {
    postcss: {
      plugins: [],
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
