FROM node:24-bookworm-slim AS ui
WORKDIR /src
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM rust:1.94-bookworm AS api
WORKDIR /src
COPY backend/ .
RUN cargo build --locked --release

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=ui /src/dist ./frontend/dist
COPY --from=api /src/target/release/pantrio /usr/local/bin/pantrio
RUN apt-get update && apt-get install -y --no-install-recommends libssl3 ca-certificates && rm -rf /var/lib/apt/lists/*
ENV BIND=0.0.0.0:8788
USER 10001:10001
CMD ["pantrio"]
