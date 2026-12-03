#!/usr/bin/env bash
# Starts the headless Orca server (`orca-ide serve`) through dev-base's entrypoint, which imports the GPG
# signing key, syncs ~/.npmrc, seeds Claude Code settings, and drops to the unprivileged `paseo` user.
set -euo pipefail

args=(
  serve
  --bind "${ORCA_BIND:-0.0.0.0}"
  --port "${ORCA_PORT:-6770}"
)

if [[ -n "${ORCA_PAIRING_ADDRESS:-}" ]]; then
  args+=(--pairing-address "$ORCA_PAIRING_ADDRESS")
fi

exec /usr/local/bin/dev-base-entrypoint.sh /opt/orca-server/bin/orca-ide "${args[@]}" "$@"
