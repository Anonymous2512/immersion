FROM node:24-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev && chown -R node:node .next
USER node
EXPOSE 3000
CMD ["sh", "-c", "node scripts/migrate.mjs && exec npx next start"]
