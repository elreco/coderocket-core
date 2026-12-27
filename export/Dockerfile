FROM node:26.15.1-bookworm-slim
WORKDIR /bot
COPY package*.json ./
RUN npm ci --omit=dev --no-fund --no-audit && mkdir data && chown node:node data
COPY . .
USER node
ENV CORE_BIND=0.0.0.0
RUN npm run check
CMD ["npm","start"]
