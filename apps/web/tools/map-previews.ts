/**
 * Photographs every town for the room forms: `pnpm maps:preview`. Run it after changing a map.
 * The pictures go to apps/web/public/maps and are committed.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OUTLAW_MAP_IDS } from '@dead-noon/shared-types';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';

const tools = fileURLToPath(new URL('.', import.meta.url));
const out = await mkdtemp(join(tmpdir(), 'dead-noon-maps-'));
await build({
  root: tools,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: out,
    emptyOutDir: true,
    target: 'es2023',
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: join(tools, 'preview.html') },
  },
});
const server = await preview({
  root: tools,
  configFile: false,
  build: { outDir: out },
  preview: { port: 0 },
});
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  await page.goto(new URL('preview.html', server.resolvedUrls!.local[0]).href);
  await page.waitForFunction('window.photograph');
  for (const id of OUTLAW_MAP_IDS) {
    const picture = await page.evaluate<string>(`photograph('${id}')`);
    await writeFile(join(tools, `../public/maps/${id}.webp`), Buffer.from(picture.split(',')[1]!, 'base64'));
    console.log(id);
  }
} finally {
  await browser.close();
  await server.close();
  await rm(out, { recursive: true, force: true });
}
