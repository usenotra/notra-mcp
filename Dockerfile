FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
WORKDIR /app
COPY package.json ./
RUN npm install --global "$(node -p "require('./package.json').packageManager")"

FROM base AS builder
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json vite.config.ts ./
COPY scripts ./scripts
COPY views ./views
COPY src ./src
COPY skills ./skills
RUN pnpm run build

FROM base AS runtime
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod
COPY --from=builder --chown=node:node /app/build ./build
COPY skills ./skills
RUN chown -R node:node /app
USER node
ENV NODE_COMPILE_CACHE=/app/.cache/node-compile-cache
RUN node --input-type=module -e 'await import("./build/server.js"); await import("./build/utils/auth.js"); await import("./build/utils/oauth-provider.js")'
ENV PORT=3000
ENV NOTRA_MCP_HOST=0.0.0.0
EXPOSE 3000
CMD ["node", "build/http.js"]
