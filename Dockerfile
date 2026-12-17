# syntax=docker/dockerfile:1
# Atlante Birraio: frontend statico e API Fastify + SQLite in un'unica immagine.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# better-sqlite3 include binari precompilati (linux x64/arm64, glibc e musl): nessuna compilazione.
# --ignore-scripts evita che npm 11 lanci node-gyp; nessun'altra dipendenza ha script di installazione.
RUN npm ci --ignore-scripts
COPY . .
# Il tipo di archivio è fissato nella build del frontend e deve coincidere con DATASET_KIND.
ARG DATASET_KIND=demo
ENV VITE_DATASET_KIND=${DATASET_KIND} VITE_DATASET_URL=/api/dataset
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-bookworm-slim
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/data/atlante.sqlite \
    BACKUP_DIR=/data/backups \
    STATIC_DIR=/app/dist
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/dist ./dist
# Il volume nominato eredita la proprietà dell'utente non privilegiato.
RUN mkdir -p /data/backups && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "build/server/index.js"]
