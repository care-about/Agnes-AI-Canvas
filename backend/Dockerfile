FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

EXPOSE 3001

ENV NODE_ENV=production
ENV DATABASE_URL=/app/data/agnes.db

CMD ["node", "dist/index.js"]
