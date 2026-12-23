import { defineConfig, devices } from '@playwright/test';

// Интеграционные тесты IndexedDB выполняют исходный API в браузере через Vite.
// Отдельный dev-сервер нужен и в CI: production preview не раздаёт исходники.
export default defineConfig({
  testDir: './browser-tests',
  fullyParallel: true,
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:5181',
    headless: true,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined,
      },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `"${process.execPath}" node_modules/vite/bin/vite.js --port 5181 --strictPort`,
    url: 'http://localhost:5181',
    reuseExistingServer: false,
    env: { VITE_SENTRY_DSN_URL: '' },
  },
});
