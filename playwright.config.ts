import { defineConfig } from '@playwright/test';
import { loadEnv, testDatabaseUrl } from './apps/api/src/config.ts';

loadEnv();

// Ports and database of its own, so the tests never meet a game that is already running.
const GAME = 'http://localhost:2577';
const API = 'http://127.0.0.1:3111';

export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  expect: { timeout: 15_000 },
  // Two real-time clients per test: running tests in parallel would distort their timing.
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: GAME,
    viewport: { width: 1024, height: 576 },
    // Uses the installed browser; set PW_CHANNEL=msedge or chromium to change it.
    channel: process.env.PW_CHANNEL ?? 'chrome',
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @dead-noon/api build && pnpm --filter @dead-noon/api start',
      url: `${API}/health`,
      env: {
        API_PORT: '3111',
        // Created and migrated by the API tests: run pnpm test before pnpm test:e2e.
        DATABASE_URL: testDatabaseUrl(process.env),
      },
    },
    {
      // The built client served by the game server, as in production.
      command:
        'pnpm --filter @dead-noon/web build && pnpm --filter @dead-noon/game-server exec tsx src/main.ts',
      url: `${GAME}/health`,
      env: { PORT: '2577', API_URL: API },
    },
  ],
});
