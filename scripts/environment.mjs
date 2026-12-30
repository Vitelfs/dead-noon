/**
 * Builds the whole game into folders of its own and serves it, away from `pnpm dev`. Nothing that is
 * edited afterwards reaches it until it is started again.
 *
 *   pnpm play      http://localhost:2600, with the accounts of development
 *   pnpm test:env  http://localhost:2577, with the test database (the one of `pnpm test:e2e`)
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';

const ENVIRONMENTS = {
  play: { port: 2600, api: 3102, database: '' },
  test: { port: 2577, api: 3127, database: '_test' },
};
const name = process.argv[2];
const chosen = ENVIRONMENTS[name];
if (!chosen) throw new Error('Use: node scripts/environment.mjs play | test');

const root = resolve(import.meta.dirname, '..');
if (existsSync(resolve(root, '.env'))) process.loadEnvFile(resolve(root, '.env'));
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing. Copy .env.example to .env.');

for (const port of [chosen.port, chosen.api]) {
  await new Promise((done, fail) => {
    const probe = createServer().once('error', () => fail(new Error(`Port ${port} is already in use`)));
    probe.listen(port, () => probe.close(done));
  });
}

const out = `dist-${name}`;
const app = (folder) => resolve(root, 'apps', folder);
const node = (folder, args, env = {}) =>
  execFileSync(process.execPath, args, {
    cwd: app(folder),
    env: { ...process.env, ...env },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
node('web', ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--logLevel', 'error']);
for (const folder of ['api', 'game-server']) node(folder, ['build.mjs'], { OUT_DIR: out });

const database = new URL(process.env.DATABASE_URL);
database.pathname += chosen.database;
const api = `http://127.0.0.1:${chosen.api}`;
const children = [];
const stop = () => {
  for (const child of children) child.kill();
  process.exit();
};
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
const start = (folder, env) => {
  const child = spawn(process.execPath, [`${out}/main.js`], {
    cwd: app(folder),
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  children.push(child);
  child.on('exit', stop);
};

start('api', { API_PORT: String(chosen.api), DATABASE_URL: database.href });
// The game answers last, so whoever waits for it finds everything ready.
for (let i = 0; ; i++) {
  const ready = await fetch(`${api}/health`).then(
    (r) => r.ok,
    () => false,
  );
  if (ready) break;
  if (i > 120) throw new Error('The accounts API did not start');
  await new Promise((r) => setTimeout(r, 250));
}
start('game-server', { PORT: String(chosen.port), API_URL: api, WEB_ROOT: resolve(app('web'), out) });
console.log(`Dead Noon (${name}): http://localhost:${chosen.port}`);
