import { defineConfig } from 'prisma/config';
import { loadEnv } from './src/config.ts';

loadEnv();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
