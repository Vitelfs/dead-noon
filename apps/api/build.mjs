import { spawn } from 'node:child_process';
import { context } from 'esbuild';

// Development runs the same bundle as production. A TypeScript loader such as tsx would load
// Nest twice, once per module system, and dependency injection relies on class identity.
const watch = process.argv.includes('--watch');

// Workspace packages and the generated Prisma client are bundled; npm packages stay external.
const bundle = await context({
  entryPoints: ['src/main.ts'],
  outfile: `${process.env.OUT_DIR ?? 'dist'}/main.js`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external: ['@nestjs/*', '@prisma/*', 'reflect-metadata', 'rxjs', 'zod'],
});
await bundle.rebuild();
if (watch) {
  await bundle.watch();
  const app = spawn(process.execPath, ['--watch', '--enable-source-maps', 'dist/main.js'], {
    stdio: 'inherit',
  });
  app.on('exit', (code) => process.exit(code ?? 0));
} else {
  await bundle.dispose();
}
