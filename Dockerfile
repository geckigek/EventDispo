# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Prisma benötigt OpenSSL
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
# Platzhalter nur für den Build; zur Laufzeit muss SESSION_SECRET gesetzt werden.
RUN SESSION_SECRET=nur-fuer-den-build-nicht-zur-laufzeit npm run build \
  && npm prune --omit=dev \
  && rm -rf .next/cache

FROM base AS runtime
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /app/package.json /app/next.config.mjs ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/scripts/init-admin.mjs ./scripts/init-admin.mjs
USER node
EXPOSE 3000
VOLUME /app/public/uploads/branding
# Migrationen anwenden, ersten Administrator anlegen (falls keiner existiert), App starten
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node scripts/init-admin.mjs && exec node node_modules/next/dist/bin/next start"]
