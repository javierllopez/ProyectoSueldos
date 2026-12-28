# ---- Stage 1: Build (Prisma Clients + Manual VitePress) ----
FROM node:22-bookworm-slim AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
COPY prisma.config.ts ./
COPY prisma ./prisma
COPY Docs/ManualUsuario/package*.json ./Docs/ManualUsuario/

RUN npm ci && npm --prefix Docs/ManualUsuario ci

COPY . .

# prisma.config.ts evalúa DATABASE_URL al ejecutar `prisma generate`.
# Este valor dummy existe solo durante el build y no queda en la imagen final.
RUN DATABASE_URL="mysql://build:build@localhost:3306/build" VITEPRESS_NO_GIT=true npm run build

# ---- Stage 2: Runtime liviano de producción ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./

# Excluye devDependencies pesadas (playwright, nodemon).
# Conserva prisma CLI exacto desde el builder (alineado a package-lock.json)
# para migraciones en Cloud Run Jobs sin descargas ni versiones sueltas.
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder /app/src ./src
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/public ./public
COPY --from=builder /app/Docs/ManualUsuario/.vitepress/dist ./Docs/ManualUsuario/.vitepress/dist

# Punto de montaje por defecto para Cloud Storage FUSE (PORTAL_STORAGE_DIR)
# Solo storage es escribible por el usuario node (código inmutable).
RUN mkdir -p /app/storage/portal && chown -R node:node /app/storage
USER node

EXPOSE 8080
CMD ["node", "src/server.js"]
