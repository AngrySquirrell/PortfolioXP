FROM node:22-alpine

WORKDIR /app

COPY server/ /app/server/
COPY public/files/ /app/public/files/
COPY public/doc/ /app/public/doc/
COPY src/config/projectsConfig.ts /app/src/config/projectsConfig.ts

ENV PORT=3001
ENV PUBLIC_DIR=/app/public

EXPOSE 3001

CMD ["node", "/app/server/index.mjs"]
