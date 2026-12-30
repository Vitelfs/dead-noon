import { build } from 'esbuild';

// Workspace packages are TypeScript source, so they are bundled; npm packages stay external.
await build({
  entryPoints: ['src/main.ts'],
  outfile: `${process.env.OUT_DIR ?? 'dist'}/main.js`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external: ['@colyseus/*', 'express', 'http-proxy-middleware', 'zod'],
});
