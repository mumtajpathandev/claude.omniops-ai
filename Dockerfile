# OmniOps API (development and test deployment). Node 22 runs the TypeScript directly.
FROM node:22-slim
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
ENV NODE_ENV=production
# Railway sets PORT. Mount a volume at /data and set OMNIOPS_DB=/data/omniops.sqlite so the database survives restarts.
CMD ["node", "--disable-warning=ExperimentalWarning", "apps/api/src/main.ts"]
