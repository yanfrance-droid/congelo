FROM node:24-slim

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY server ./server
COPY web ./web

EXPOSE 3002
CMD ["node", "server/src/index.js"]
