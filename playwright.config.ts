import { defineConfig } from '@playwright/test';

// Ports, build and database of its own, so the tests never meet a game that is already running.
const GAME = 'http://localhost:2577';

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
  webServer: {
    command: 'node scripts/environment.mjs test',
    url: `${GAME}/health`,
    timeout: 120_000,
  },
});
