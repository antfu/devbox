# syntax=docker/dockerfile:1
# Headless T3 Code server (`t3 serve`) on the shared dev-base toolchain, so it gets the same agent CLIs,
# GPG commit signing and browser setup as paseo.
FROM dev-base

ARG T3CODE_VERSION=latest
RUN set -eu; \
  case "$(uname -m)" in aarch64|arm64) arch=arm64 ;; x86_64|amd64) arch=x64 ;; *) echo "unsupported arch: $(uname -m)" >&2; exit 1 ;; esac; \
  tag="$T3CODE_VERSION"; \
  if [ "$tag" = latest ]; then \
    effective="$(curl -fsSL -o /dev/null -w '%{url_effective}' https://github.com/pingdotgg/t3code/releases/latest)"; \
    tag="${effective##*/}"; \
  fi; \
  ver="${tag#v}"; \
  archive="t3-${ver}-linux-${arch}.tar.gz"; \
  base="https://github.com/pingdotgg/t3code/releases/download/v${ver}"; \
  tmp="$(mktemp -d)"; \
  trap 'rm -rf "$tmp"' EXIT; \
  curl -fsSL "${base}/${archive}" -o "${tmp}/${archive}"; \
  curl -fsSL "${base}/SHA256SUMS" -o "${tmp}/SHA256SUMS"; \
  (cd "$tmp" && grep " \*\?${archive}\$" SHA256SUMS | sha256sum --check); \
  mkdir -p /opt/t3code; \
  tar -xzf "${tmp}/${archive}" -C /opt/t3code --strip-components=1; \
  printf '#!/bin/sh\nexec /opt/t3code/t3 "$@"\n' > /usr/local/bin/t3; \
  chmod 755 /usr/local/bin/t3; \
  /usr/local/bin/t3 --version

COPY --chmod=755 t3code-entrypoint.sh /usr/local/bin/t3code-entrypoint.sh

EXPOSE 3773

# Override paseo-base's healthcheck (which probes port 6767 /api/health).
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS --noproxy '*' --max-time 3 -o /dev/null "http://127.0.0.1:${T3CODE_PORT:-3773}/api/auth/session"

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/t3code-entrypoint.sh"]
