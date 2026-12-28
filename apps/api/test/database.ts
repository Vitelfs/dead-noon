import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { testDatabaseUrl } from '../src/config.ts';

/** Brings the test database up to date. It must exist and belong to the user of DATABASE_URL. */
export default function setup(): void {
  execSync('pnpm exec prisma migrate deploy', {
    cwd: resolve(import.meta.dirname, '..'),
    env: { ...process.env, DATABASE_URL: testDatabaseUrl(process.env) },
    stdio: 'pipe',
  });
}
