FROM node:26-slim@sha256:733cc443cf6497f7bbaa3e522c0367f36a806b53713eae68cbc28bfbc5e8849b AS base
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
EXPOSE 3000
CMD ["node", "build/http.js"]
