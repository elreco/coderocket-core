FROM node:22.19.0-bookworm-slim AS deps
WORKDIR /core
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
FROM deps AS build
COPY . .
RUN --network=none npm run check && npm run build && npm test
FROM build AS app
RUN mkdir -p data && chown node:node data
USER node
ENV CORE_BIND=0.0.0.0
EXPOSE 3218
CMD ["npm","start"]
