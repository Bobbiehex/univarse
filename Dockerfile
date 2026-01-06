FROM node:20-alpine

# Install dependencies needed for native modules
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Copy dependency files
COPY package.json npm.lock ./

# Install dependencies with cache mount for faster rebuilds
RUN --mount=type=cache,target=/root/.npm \
    --mount=type=cache,target=/app/.npm/cache \
    npm install --frozen-lockfile --prefer-offline

# Copy prisma schema and generate client
COPY prisma ./prisma/
RUN npm generate

# Copy source code (this layer changes most frequently)
COPY . .

# Expose application port
EXPOSE 3001

# Start development server with hot reload
CMD ["npm", "dev"]
