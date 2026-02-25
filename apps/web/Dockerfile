FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
RUN npm install
COPY . .
WORKDIR /app/apps/web
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/apps/web ./
COPY --from=builder /app/node_modules ./node_modules
RUN npm install --omit=dev
EXPOSE 3000
CMD ["npm", "run", "start"]