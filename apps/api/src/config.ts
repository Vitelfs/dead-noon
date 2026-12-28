import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Loads the .env of the repository, if there is one. Variables already set win. */
export function loadEnv(): void {
  // Same depth from src and from the bundle in dist.
  const file = resolve(import.meta.dirname, '../../../.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

export function databaseUrl(env: NodeJS.ProcessEnv): string {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  throw new Error(
    'DATABASE_URL is missing. Copy .env.example to .env and point it to a PostgreSQL database.',
  );
}

/** Tests use a database of their own, next to the development one. */
export function testDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const url = new URL(databaseUrl(env));
  url.pathname += '_test';
  return url.href;
}

export const SESSION_COOKIE = 'dead_noon_session';
export const SESSION_DAYS = 30;
export const TICKET_MINUTES = 10;
