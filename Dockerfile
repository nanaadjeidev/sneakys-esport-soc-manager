FROM node:20-alpine AS client-build
ARG SOURCEMAP=false
WORKDIR /app
COPY client/package.json client/package-lock.json ./client/
RUN cd client && npm ci
COPY client ./client
COPY VERSION ./
COPY images/icons ./client/public/images/icons
RUN cd client && SOURCEMAP=${SOURCEMAP} npm run build

FROM node:20-alpine AS server-deps
WORKDIR /app
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY server ./server
COPY --from=client-build /app/client/dist ./client/dist
COPY data ./data
COPY images ./images
COPY database ./database
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# su-exec lets the entrypoint (running as root) drop to the app user after
# fixing volume-mounted directory ownership at container startup.
RUN apk add --no-cache su-exec postgresql-client \
  && addgroup -S app && adduser -S app -G app \
  && chown -R app:app /app \
  && chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server/index.js"]
