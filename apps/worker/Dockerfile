FROM node:22-bookworm-slim

ENV HEADLESS=false
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

# System dependencies for Google Chrome + virtual X11 display (xvfb) to avoid Akamai 403
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    fonts-liberation \
    gnupg \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxkbcommon0 \
    libxrandr2 \
    xauth \
    xdg-utils \
    xvfb \
  && curl -fsSL https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /usr/share/keyrings/google-chrome.gpg \
  && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] http://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends google-chrome-stable \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json turbo.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/worker/package.json ./apps/worker/package.json

RUN pnpm install --prod=false --frozen-lockfile --filter @neoenergia/worker...

# Copy source code and compile
COPY packages/shared ./packages/shared
COPY apps/worker ./apps/worker

RUN pnpm --filter @neoenergia/shared build && pnpm --filter @neoenergia/worker build

ENV NODE_ENV=production
WORKDIR /app/apps/worker
EXPOSE 3001

CMD ["sh", "-c", "rm -f /tmp/.X99-lock && Xvfb :99 -screen 0 1366x768x24 -nolisten tcp -ac >/tmp/xvfb.log 2>&1 & export DISPLAY=:99; exec node dist/index.js"]
