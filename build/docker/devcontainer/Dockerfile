# syntax=docker/dockerfile:1
# web-toolchain-dockerfile: v1.1.2. Copy to build/docker/devcontainer/Dockerfile
# in a web project (handbook software/conventions/gui-projects.md §2). Keep it
# verbatim: every version is in scripts/tool-pins.sh.
#
# Stages: `fetch` (build-only: downloads and verifies Node and trivy),
# `base` (the base image by digest, Node and its bundled npm, a non-root
# user) and `toolchain` (base plus make, git, the Playwright release's
# operating-system browser dependencies, and trivy, which the toolchain-image
# publish scan runs inside this image). A web project has no `integration`
# stage: its e2e tests run in `toolchain` against the core project's server
# release.
#
# BASE_IMAGE is the pin file's digest reference; build/web.mk passes it. The
# `base` stage applies the Ubuntu archive's updates over it (`apt-get
# upgrade`), so a fix the archive publishes reaches the image at its next
# build without waiting for the tag to be republished; the toolchain-image
# trivy gate refuses an image that still carries a fixed HIGH or CRITICAL
# vulnerability. No
# ARG or ENV carries a proxy or registry address: the apt proxy and the npm
# registry reach the build only as the BuildKit secrets apt_proxy and
# npm_registry (devcontainer.md §4).
ARG BASE_IMAGE

FROM ${BASE_IMAGE} AS fetch
ARG TARGETARCH
RUN --mount=type=secret,id=apt_proxy \
    set -eu; \
    p="$(cat /run/secrets/apt_proxy 2>/dev/null || :)"; \
    if [ -n "$p" ]; then printf 'Acquire::http::Proxy "%s";\n' "$p" > /etc/apt/apt.conf.d/99proxy; fi; \
    apt-get update; \
    apt-get install -y --no-install-recommends ca-certificates curl libatomic1 xz-utils; \
    rm -f /etc/apt/apt.conf.d/99proxy; \
    rm -rf /var/lib/apt/lists/*
COPY scripts/tool-pins.sh scripts/install-trivy.sh /pins/scripts/
COPY .trivy-version /pins/.trivy-version
RUN set -eu; \
    . /pins/scripts/tool-pins.sh; \
    case "$TARGETARCH" in \
      amd64) arch=x64; sum="$NODE_SHA256_X64" ;; \
      arm64) arch=arm64; sum="$NODE_SHA256_ARM64" ;; \
      *) echo "no Node pin for $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    f="node-v${NODE_VERSION}-linux-${arch}.tar.xz"; \
    curl -fsSL --proto '=https' --tlsv1.2 -o "/tmp/$f" "https://nodejs.org/dist/v${NODE_VERSION}/$f"; \
    echo "$sum  /tmp/$f" | sha256sum -c -; \
    mkdir -p /opt/node; \
    tar -xJf "/tmp/$f" -C /opt/node --strip-components=1 --no-same-owner; \
    rm -f "/tmp/$f"; \
    [ "$(/opt/node/bin/node --version)" = "v${NODE_VERSION}" ]; \
    [ "$(/opt/node/bin/node /opt/node/lib/node_modules/npm/bin/npm-cli.js --version)" = "${NPM_VERSION}" ]; \
    sh /pins/scripts/install-trivy.sh /opt/trivy

# Node's linux builds load libatomic.so.1, which the base image lacks: every
# stage that runs node installs libatomic1 first.
FROM ${BASE_IMAGE} AS base
COPY --from=fetch /opt/node /opt/node
ENV PATH=/opt/node/bin:$PATH \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
RUN --mount=type=secret,id=apt_proxy \
    set -eu; \
    p="$(cat /run/secrets/apt_proxy 2>/dev/null || :)"; \
    if [ -n "$p" ]; then printf 'Acquire::http::Proxy "%s";\n' "$p" > /etc/apt/apt.conf.d/99proxy; fi; \
    apt-get update; \
    DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends; \
    apt-get install -y --no-install-recommends libatomic1; \
    rm -f /etc/apt/apt.conf.d/99proxy; \
    rm -rf /var/lib/apt/lists/*; \
    node --version >/dev/null; \
    groupadd -g 10001 dev; \
    useradd -u 10001 -g 10001 -M -d /tmp -s /bin/bash dev; \
    mkdir -p /src; chown 10001:10001 /src

FROM base AS toolchain
COPY scripts/tool-pins.sh /pins/tool-pins.sh
# Playwright's own installer names the browser packages for its release; it
# runs from a throwaway npm cache that leaves the image in the same RUN.
RUN --mount=type=secret,id=apt_proxy \
    --mount=type=secret,id=npm_registry \
    set -eu; \
    . /pins/tool-pins.sh; \
    p="$(cat /run/secrets/apt_proxy 2>/dev/null || :)"; \
    if [ -n "$p" ]; then printf 'Acquire::http::Proxy "%s";\n' "$p" > /etc/apt/apt.conf.d/99proxy; fi; \
    r="$(cat /run/secrets/npm_registry 2>/dev/null || :)"; \
    apt-get update; \
    apt-get install -y --no-install-recommends bash ca-certificates git make; \
    npm_config_cache=/tmp/npm-once npm_config_registry="${r:-https://registry.npmjs.org/}" \
      npx -y "playwright@${PLAYWRIGHT_VERSION}" install-deps; \
    rm -rf /tmp/npm-once /root/.npm /etc/apt/apt.conf.d/99proxy /var/lib/apt/lists/* /pins
COPY --from=fetch /opt/trivy/trivy /usr/local/bin/trivy
USER 10001:10001
WORKDIR /src
