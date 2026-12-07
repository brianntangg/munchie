import { defineConfig, devices } from '@playwright/test';

// BASE_URL is the deployed app (staging or production). See README.md in this folder for every variable.
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Free-tier hosts can be slow right after a deploy; one retry absorbs a cold start without hiding real failures.
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['github']] : [['list']],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:8080',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
    viewport: { width: 430, height: 900 },
  },
});
