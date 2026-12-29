FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js proef.js ./
COPY lib ./lib
COPY public ./public
ENV NODE_ENV=production DATA_MAP=/data POORT=3000
RUN mkdir -p /data && chown node:node /data
USER node
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/api/gezond >/dev/null || exit 1
CMD ["node","server.js"]
