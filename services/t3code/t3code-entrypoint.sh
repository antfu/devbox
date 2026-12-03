#!/usr/bin/env bash
# Starts the headless T3 Code server (`t3 serve`) through dev-base's entrypoint, which imports the GPG
# signing key, syncs ~/.npmrc, seeds Claude Code settings, and drops to the unprivileged `paseo` user.
set -euo pipefail

exec /usr/local/bin/dev-base-entrypoint.sh /usr/local/bin/t3 serve \
  --host "${T3CODE_HOST:-0.0.0.0}" \
  --port "${T3CODE_PORT:-3773}" \
  --no-browser \
  "$@"
