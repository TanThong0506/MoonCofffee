FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/ apps/
COPY packages/ packages/
RUN npm ci
ENV EXPO_NO_TELEMETRY=1
EXPOSE 8081 8082 8083
