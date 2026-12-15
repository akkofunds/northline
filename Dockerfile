FROM node:22-alpine
WORKDIR /app
COPY package.json server.cjs rooms.mjs relay.mjs asset-index.mjs ./
COPY public ./public
ENV HOST=0.0.0.0
ENV PORT=4173
EXPOSE 4173
USER node
CMD ["node", "server.cjs"]
