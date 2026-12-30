import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { outlawMap, prepareWays } from '@dead-noon/game-core';
import { ROOMS, ROOMS_PATH } from '@dead-noon/protocol';
import { MAP_SIZES, OUTLAW_MAP_IDS } from '@dead-noon/shared-types';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { apiUrl } from './accounts.ts';
import { TournamentRoom, WantedRoom } from './CrowdRoom.ts';
import { DuelRoom } from './DuelRoom.ts';
import { listRooms } from './listing.ts';
import { OutlawRoom } from './OutlawRoom.ts';
import { QueueRoom, RankedRoom } from './ranked.ts';

const port = Number(process.env.PORT ?? 2567);
/** Built client. When present, this process serves the whole game from a single origin. */
const webRoot = resolve(process.env.WEB_ROOT ?? resolve(import.meta.dirname, '../../web/dist'));

const server = new Server({
  greet: false,
  transport: new WebSocketTransport({ pingInterval: 3000, pingMaxRetries: 3, maxPayload: 4096 }),
  express: (app) => {
    app.get('/health', (_req, res) => {
      res.json({ status: 'ok' });
    });
    app.get(ROOMS_PATH, async (_req, res) => {
      // Public data without credentials; in development the page comes from another port.
      res.set({ 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
      res.json(await listRooms());
    });
    // Accounts share this origin, so their cookie needs no cross-site exceptions.
    app.use(
      createProxyMiddleware({
        target: apiUrl,
        pathFilter: '/api/**',
        xfwd: true,
        on: {
          error: (_error, _req, res) => {
            if (!('writeHead' in res) || res.headersSent) return;
            res.writeHead(503, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ message: 'Serviço de contas indisponível' }));
          },
        },
      }),
    );
    if (existsSync(resolve(webRoot, 'index.html'))) {
      app.use(express.static(webRoot));
      app.get(/^\/(?!matchmake|health|assets|api).*/, (_req, res) => {
        res.sendFile(resolve(webRoot, 'index.html'));
      });
    }
  },
});
server.define(ROOMS.private, DuelRoom);
server.define(ROOMS.ranked, RankedRoom);
server.define(ROOMS.queue, QueueRoom);
server.define(ROOMS.wanted, WantedRoom);
server.define(ROOMS.tournament, TournamentRoom);
server.define(ROOMS.outlaw, OutlawRoom);

// Development aid: adds delay to every connection, e.g. SIMULATED_LATENCY_MS=80.
const latency = Number(process.env.SIMULATED_LATENCY_MS ?? 0);
if (latency > 0) server.simulateLatency(latency);

const host = process.env.HOST ?? '0.0.0.0';
await server.listen(port, host);
console.log(`Dead Noon game server listening on ${host}:${port}`);

// Bots need to know the ways of a town, and looking for them during a match would stop every room.
for (const size of MAP_SIZES)
  for (const id of OUTLAW_MAP_IDS) {
    await new Promise((done) => setTimeout(done, 20));
    prepareWays(outlawMap(id, size));
  }
