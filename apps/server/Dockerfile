FROM node:20-alpine AS builder
WORKDIR /app

# Install workspace deps
COPY package.json package-lock.json ./
COPY apps/server/package.json ./apps/server/
COPY packages/shared/package.json ./packages/shared/
RUN npm install

# Build server
COPY . .
WORKDIR /app/apps/server
RUN npm run build

# --- Runtime image ---
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# Copy built server + workspace deps + package metadata
COPY --from=builder /app/apps/server ./apps/server
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./

WORKDIR /app/apps/server
RUN npm install --omit=dev

EXPOSE 4000
CMD ["npm", "run", "start"]