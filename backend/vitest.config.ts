import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    clearMocks: true,
    coverage: {
      include: ['src/lib/server/**/*.ts', 'app/api/**/route.ts'],
      reporter: ['text', 'lcov'],
      thresholds: {
        lines: 85,
        'src/lib/server/**': {
          lines: 85,
        },
      },
    },
  },
});
