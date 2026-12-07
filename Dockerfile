# BengkelKu - Node.js 22 + Express + PostgreSQL (driver `pg`)
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PORT=3000

WORKDIR /app

# Manifest + lockfile disalin lebih dulu supaya cache layer npm install tidak batal saat kode berubah.
# npm ci memasang versi yang persis sama dengan package-lock.json, jadi build di mesin lain tidak meleset.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# Hanya yang benar-benar dijalankan server yang disalin, bukan seluruh folder kerja
# (test, data lokal, .env, dan file sisa tidak ikut masuk image).
COPY --chown=node:node server.js ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
