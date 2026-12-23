import { fileURLToPath } from 'node:url';
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config';
import viteConfig from './vite.config';

const coverageThreshold = 80;

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      coverage: {
        provider: 'v8',
        reporter: ['text', 'json-summary', 'html'],
        include: ['src/**/*.{ts,vue}'],
        exclude: [
          'src/**/__tests__/**',
          'src/**/*.d.ts',
          'src/**/*.dto.ts',
          'src/api/interfaces/**',
          'src/mocks/**',
          'src/types/**',
          'src/main.ts',
          'src/router/index.ts',
          'src/stores/counter.ts',
          'src/api/labs/LabsApi.ts',
        ],
        thresholds: {
          lines: coverageThreshold,
          functions: coverageThreshold,
          branches: coverageThreshold,
          statements: coverageThreshold,
        },
      },
      environment: 'jsdom',
      setupFiles: ['src/__tests__/setup.ts'],
      exclude: [...configDefaults.exclude, 'e2e/**', 'browser-tests/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
  }),
);
