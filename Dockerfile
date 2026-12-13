FROM node:24-bookworm-slim AS workspace
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/

FROM workspace AS build
RUN npm ci
COPY client/ ./client/
RUN npm run build

FROM workspace AS runtime
RUN npm ci --omit=dev --workspace server --include-workspace-root=false \
    && npm cache clean --force
COPY --from=build /app/client/dist/ ./client/dist/
COPY server/server.js ./server/
COPY server/src/ ./server/src/
ENV HOST=0.0.0.0
WORKDIR /app/server
USER node
EXPOSE 5000
CMD ["node", "server.js"]
