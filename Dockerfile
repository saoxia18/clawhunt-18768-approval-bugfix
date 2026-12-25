FROM node:20-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive

# Chromium for Playwright end-to-end UI tests; python3 for matrix / license scripts.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
     chromium \
     fonts-liberation \
     ca-certificates \
     patch \
     python3 \
     tar \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV CHROME_PATH=/usr/bin/chromium
ENV NODE_ENV=development

COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

COPY workspace/package.json workspace/package-lock.json ./workspace/
RUN cd workspace && npm ci --include=dev --no-audit --no-fund

COPY . .
RUN chmod +x scripts/verify_all.sh verifier/initial_must_fail.sh

CMD ["bash", "-c", "bash scripts/verify_all.sh && python3 scripts/run_matrix.py"]
