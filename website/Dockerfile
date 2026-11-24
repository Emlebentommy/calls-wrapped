# Calls Wrapped – Website calls-wrapped.de inklusive Browser-Demo unter /demo/
# Build-Kontext: Repository-Wurzel  →  docker build -f website/Dockerfile .

# 1) Web-Version (Demo) bauen
FROM node:22.23.5-alpine3.24 AS demo
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build:demo

# 2) Statischer Webserver
FROM nginx:1.30.8-alpine3.24
COPY website/nginx/default.conf website/nginx/security-headers.inc /etc/nginx/conf.d/
COPY website/public/ /usr/share/nginx/html/
COPY --from=demo /app/dist-demo/ /usr/share/nginx/html/demo/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
