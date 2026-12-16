FROM node:24-slim@sha256:dc26ae92c9fb15cf6b1d63e20f0944b2efe0f115b20e00be48fb23fceb061c54 AS base
WORKDIR /app
RUN corepack enable

FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json vite.config.ts ./
COPY scripts ./scripts
COPY views ./views
COPY src ./src
COPY skills ./skills
RUN pnpm run build

FROM base AS runtime
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod
COPY --from=builder --chown=node:node /app/build ./build
COPY skills ./skills
RUN chown -R node:node /app
USER node
ENV NODE_COMPILE_CACHE=/app/.cache/node-compile-cache
RUN node --input-type=module -e 'await import("./build/server.js"); await import("./build/utils/auth.js"); await import("./build/utils/oauth-provider.js")'
ENV PORT=3000
EXPOSE 3000
CMD ["node", "build/http.js"]
