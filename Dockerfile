# Cinehub Offshore Self-Hosted Production Dockerfile
# Node 20 on Alpine Linux + Native FFmpeg for HLS Transcoding

FROM node:20-alpine AS base

# Install system dependencies: ffmpeg for HLS transcoding, python3/make for native modules if needed
RUN apk add --no-cache ffmpeg tzdata

WORKDIR /app

# Install server dependencies
COPY server/package*.json ./server/
RUN cd server && npm install --omit=dev

# Copy entire application (frontend + backend)
COPY . .

# Ensure media directory exists
RUN mkdir -p media server/data

ENV NODE_ENV=production
ENV PORT=5000
EXPOSE 5000

WORKDIR /app/server
CMD ["node", "server.js"]
