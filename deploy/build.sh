#!/bin/sh
set -eu
cd "$(dirname "$0")"
docker run --rm --name pantrio-build \
  -v "$PWD/../backend:/src:ro" -v pantrio_registry:/usr/local/cargo/registry \
  -v pantrio_target:/target -v "$PWD:/out" -w /src \
  -e CARGO_TARGET_DIR=/target -e CARGO_PROFILE_RELEASE_OPT_LEVEL=1 \
  rust:1.94-bookworm sh -c 'cargo build -j2 --locked --release && cp /target/release/pantrio /out/pantrio'
