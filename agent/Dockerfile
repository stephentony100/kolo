# Build from the repo root:  docker build -f agent/Dockerfile -t kolo-agent .
# Run with a persistent volume mounted at /data (docker run -v ..., or a Railway volume; Railway rejects a
# VOLUME instruction) and the env vars from agent/.env.example.
FROM node:24-slim
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY shared ./shared
COPY agent ./agent
RUN pnpm install --frozen-lockfile --filter @kolo/agent... --prod=false
ENV DATA_DIR=/data NODE_ENV=production
EXPOSE 8787
WORKDIR /app/agent
CMD ["node", "src/main.ts"]
