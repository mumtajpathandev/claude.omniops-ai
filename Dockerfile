# OmniOps API and web app (development and test deployment). Node 22 runs the TypeScript directly.
FROM node:22-slim
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
# Build both front ends (APP-007): the offline sample prototype at /prototype/, and the signed-in web app served at /.
# The web build lives in apps/web (build.mjs); until that folder exists the step is skipped with a note, and the API still starts (its page route then answers 503).
RUN node apps/prototype/build.cjs \
 && if [ -f apps/web/build.mjs ]; then node apps/web/build.mjs; else echo "apps/web/build.mjs not found: skipping the web build"; fi
ENV NODE_ENV=production
# Run as the unprivileged node user; /data holds the SQLite database and (demo only) the test accounts file.
RUN mkdir -p /data && chown -R node:node /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Railway sets PORT. SQLite: mount a volume at /data and set OMNIOPS_DB=/data/omniops.sqlite so the database survives restarts.
# PostgreSQL (docs/database.md, docs/deployment.md): commit `pnpm add pg` first, then set DATABASE_URL instead; no volume is needed.
# Sign-in: set OMNIOPS_SESSION_SECRET (32+ characters) and OMNIOPS_BOOTSTRAP_ADMIN_EMAIL / OMNIOPS_BOOTSTRAP_ADMIN_PASSWORD (docs/deployment.md).
CMD ["node", "--disable-warning=ExperimentalWarning", "apps/api/src/main.ts"]
