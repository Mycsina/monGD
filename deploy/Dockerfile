# Stage 1: Build browser bundle (compiled Blood WASM is committed under web/public/mongd.wasm)
FROM oven/bun:1-alpine AS builder

WORKDIR /build
COPY web/ web/
RUN cd web && bun run build:js

# Stage 2: Serve static assets and WASM with Nginx
FROM nginx:1-alpine

COPY --from=builder /build/web/public /usr/share/nginx/html
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
