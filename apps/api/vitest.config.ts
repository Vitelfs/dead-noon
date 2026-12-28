import { defineConfig } from 'vitest/config';
import { loadEnv, testDatabaseUrl } from './src/config.ts';

loadEnv();

export default defineConfig({
  test: {
    globalSetup: './test/database.ts',
    env: { DATABASE_URL: testDatabaseUrl(process.env) },
    hookTimeout: 30_000,
  },
});
