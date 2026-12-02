# syntax=docker/dockerfile:1
# Headless Orca server (`orcad` + `orca-ide` CLI) on the shared dev-base toolchain, so it gets the same
# agent CLIs, GPG commit signing and browser setup as paseo.
FROM dev-base

ARG ORCA_VERSION=latest
RUN set -eu; \
  case "$(uname -m)" in aarch64|arm64) arch=arm64 ;; x86_64|amd64) arch=x64 ;; *) echo "unsupported arch: $(uname -m)" >&2; exit 1 ;; esac; \
  if [ "$ORCA_VERSION" = latest ]; then \
    base="https://github.com/stablyai/orca/releases/latest/download"; \
  else \
    base="https://github.com/stablyai/orca/releases/download/${ORCA_VERSION}"; \
  fi; \
  tmp="$(mktemp -d)"; \
  trap 'rm -rf "$tmp"' EXIT; \
  curl -fsSL "${base}/orca-server-linux-${arch}.tar.gz" -o "${tmp}/orca-server-linux-${arch}.tar.gz"; \
  curl -fsSL "${base}/orca-server-sha256sums.txt" -o "${tmp}/orca-server-sha256sums.txt"; \
  (cd "$tmp" && sha256sum --check --ignore-missing orca-server-sha256sums.txt); \
  mkdir -p /opt/orca-server; \
  tar -xzf "${tmp}/orca-server-linux-${arch}.tar.gz" -C /opt/orca-server --strip-components=1; \
  ln -sf /opt/orca-server/bin/orca-ide /usr/local/bin/orca-ide; \
  ln -sf /opt/orca-server/bin/orca-ide /usr/local/bin/orca

COPY --chmod=755 orca-entrypoint.sh /usr/local/bin/orca-entrypoint.sh
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/orca-entrypoint.sh"]
