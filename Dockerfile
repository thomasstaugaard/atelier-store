FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && npm install -g pnpm@12.29.0 && chown node:node /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY src ./src
COPY next.config.ts tsconfig.json ./
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_APP_URL
USER node
RUN node_modules/.bin/next build --experimental-build-mode compile
# Railway private Postgres is available at runtime. Prerender with real catalogue IDs.
CMD ["sh", "-ec", "node_modules/.bin/next build --experimental-build-mode generate && exec node_modules/.bin/next start -H 0.0.0.0"]
