# Node 22 mantiene node:sqlite experimental. better-sqlite3 se compila en el stage de build
# y el stage final se queda con ese binario, sin el toolchain.

FROM node:22-alpine AS build

# Coolify también inyecta NODE_ENV=production en el build. Esta etapa tiene que
# ver las devDependencies: ahí están Vite y el typecheck.
ENV NODE_ENV=development

RUN apk add --no-cache python3 make g++
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build
RUN npm run typecheck
RUN npm prune --omit=dev

FROM node:22-alpine AS runtime

# Coolify revisa el healthcheck con curl. wget de busybox prueba localhost en IPv6 y el server escucha en IPv4.
RUN apk add --no-cache sqlite curl
WORKDIR /app

ENV NODE_ENV=production
ENV DATA_DIR=/data

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/src/lib/bracketGenerator.ts ./src/lib/bracketGenerator.ts
COPY --from=build /app/src/lib/matchScoring.ts ./src/lib/matchScoring.ts
COPY --from=build /app/src/lib/database.types.ts ./src/lib/database.types.ts
COPY scripts/backup-sqlite.sh /usr/local/bin/backup-sqlite
COPY scripts/drill-backup.sh /usr/local/bin/drill-backup

RUN chmod 755 /usr/local/bin/backup-sqlite /usr/local/bin/drill-backup \
    && mkdir -p /data

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--experimental-strip-types", "server/index.ts"]
