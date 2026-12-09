# «Ертегі әлемі» — серверге орнатуға арналған контейнер
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
# Деректер қоры осы томда сақталады (резервтік көшірмесін жасап тұрыңыз)
ENV DB_FILE=/data/ertegi.db PORT=3000 TRUST_PROXY=1 COOKIE_SECURE=1
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
USER node
EXPOSE 3000
CMD ["node", "server.js"]
