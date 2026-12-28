import { createApp } from './app.ts';
import { loadEnv } from './config.ts';

loadEnv();

const port = Number(process.env.API_PORT ?? 3101);
// Local by default: visitors arrive through the proxy of the page.
const host = process.env.API_HOST ?? '127.0.0.1';
const app = await createApp();
await app.listen(port, host);
console.log(`Dead Noon API listening on ${host}:${port}`);
