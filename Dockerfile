# Étape 1 : dépendances (outils de compilation au cas où better-sqlite3 n'a pas de binaire prêt)
FROM node:24-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Étape 2 : image finale, légère
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY server ./server
COPY web ./web
EXPOSE 3002
USER node
CMD ["node", "server/src/index.js"]
