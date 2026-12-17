FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends libssl3 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY pantrio /usr/local/bin/pantrio
COPY dist ./frontend/dist
ENV BIND=0.0.0.0:8788
USER 10001:10001
CMD ["pantrio"]
