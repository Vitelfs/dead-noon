FROM node:24-alpine AS build
WORKDIR /app
RUN npm install --global pnpm@12.14.0
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @dead-noon/web --filter @dead-noon/game-server --filter @dead-noon/api build
RUN pnpm --filter @dead-noon/game-server deploy --prod --legacy /out/game
RUN pnpm --filter @dead-noon/api deploy --prod --legacy /out/api

# Applies pending migrations and exits. It needs the Prisma CLI, which the API does not.
FROM build AS migrate
CMD ["pnpm", "--filter", "@dead-noon/api", "db:migrate"]

FROM node:24-alpine AS api
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=3101
COPY --from=build /out/api/node_modules ./node_modules
COPY --from=build /out/api/package.json ./package.json
COPY --from=build /app/apps/api/dist ./dist
USER node
EXPOSE 3101
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:3101/health || exit 1
CMD ["node", "dist/main.js"]

# Hosts the rooms, the built client and the way to the API, all on one port.
FROM node:24-alpine AS game
WORKDIR /app
ENV NODE_ENV=production PORT=2567 WEB_ROOT=/app/web
COPY --from=build /out/game/node_modules ./node_modules
COPY --from=build /out/game/package.json ./package.json
COPY --from=build /app/apps/game-server/dist ./dist
COPY --from=build /app/apps/web/dist ./web
USER node
EXPOSE 2567
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:2567/health || exit 1
CMD ["node", "dist/main.js"]
