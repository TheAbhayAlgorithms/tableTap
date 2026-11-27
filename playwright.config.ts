import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3005',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'pnpm --filter @tabletap/web exec next start -H 127.0.0.1 -p 3005',
    url: 'http://127.0.0.1:3005/api/health',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
