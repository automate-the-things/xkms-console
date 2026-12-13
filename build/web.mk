# web-make: v1.0. Copy VERBATIM to build/web.mk in a web project (handbook
# software/conventions/gui-projects.md §2). The project's Makefile sets
# WEB_NAME (the repository name) and, when the build writes elsewhere than
# dist/, DIST_DIR, then `include build/web.mk`, and defines none of the
# targets below itself. package.json defines the scripts lint, typecheck,
# test, build and e2e.
#
# web-name prints WEB_NAME (the release workflow's asset name).
# Toolchain targets, read by scripts/ci-image-cache.sh on the runner:
#   toolchain-hash          the content hash of the image's inputs
#   toolchain-image         <WEB_NAME>-toolchain:<hash>
#   docker-build-toolchain  builds it; APT_PROXY and NPM_REGISTRY from the
#                           caller's environment reach the build only as
#                           BuildKit secrets
# Project targets, run inside the toolchain image:
#   deps     the pins agree with package.json, then `npm ci`
#   deps-tar `deps`, with node_modules as a tar stream on stdout (CI)
#   lint, typecheck, test, build        `npm run <target>`
#   e2e      the Playwright browsers of the pinned release, then
#            `npm run e2e` with CORE_SERVER_DIR, the unpacked core server
#            release CI puts in .core/server
#   dist     build/<WEB_NAME>-<VERSION>.tar.gz and its .sha256
#   dist-tar `dist`, with those two files as a tar stream on stdout (CI)

ifndef WEB_NAME
$(error WEB_NAME is not set: the Makefile sets it to the repository name before `include build/web.mk`)
endif
DIST_DIR ?= dist
TOOLCHAIN_DOCKERFILE := build/docker/devcontainer/Dockerfile
TOOLCHAIN_INPUTS := $(TOOLCHAIN_DOCKERFILE) scripts/tool-pins.sh scripts/install-trivy.sh .trivy-version
TOOLCHAIN_HASH := $(shell cat $(TOOLCHAIN_INPUTS) 2>/dev/null | sha256sum | cut -c1-16)
TOOLCHAIN_IMAGE := $(WEB_NAME)-toolchain:$(TOOLCHAIN_HASH)
BASE_IMAGE := $(shell . ./scripts/tool-pins.sh && printf '%s' "$$BASE_IMAGE")

.PHONY: web-name toolchain-hash toolchain-image docker-build-toolchain deps deps-tar lint typecheck test build e2e dist dist-version dist-tar

web-name:
	@echo '$(WEB_NAME)'

toolchain-hash:
	@echo '$(TOOLCHAIN_HASH)'

toolchain-image:
	@echo '$(TOOLCHAIN_IMAGE)'

# The proxies reach the build as secrets read from private temporary files,
# which the recipe's EXIT trap deletes; never on the command line.
export APT_PROXY NPM_REGISTRY
docker-build-toolchain:
	@for f in $(TOOLCHAIN_INPUTS); do [ -f "$$f" ] || { echo "$$f is missing" >&2; exit 1; }; done; \
	d=$$(mktemp -d) || exit 1; trap 'rm -rf -- "$$d"' EXIT; \
	( umask 077; printf '%s' "$${APT_PROXY:-}" > "$$d/apt"; printf '%s' "$${NPM_REGISTRY:-}" > "$$d/npm" ); \
	DOCKER_BUILDKIT=1 docker build -f $(TOOLCHAIN_DOCKERFILE) --target toolchain \
		--build-arg BASE_IMAGE='$(BASE_IMAGE)' \
		--secret id=apt_proxy,src="$$d/apt" --secret id=npm_registry,src="$$d/npm" \
		-t '$(TOOLCHAIN_IMAGE)' .

# The pins in scripts/tool-pins.sh against the running toolchain and
# package.json: engines.node is the Node pin, packageManager is npm@<pin>,
# and @playwright/test, when present, is exactly the Playwright pin.
deps:
	@. ./scripts/tool-pins.sh; \
	[ "$$(node --version)" = "v$$NODE_VERSION" ] || { echo "node $$(node --version) is not the pin v$$NODE_VERSION: run in the toolchain image" >&2; exit 1; }; \
	[ "$$(npm --version)" = "$$NPM_VERSION" ] || { echo "npm $$(npm --version) is not the pin $$NPM_VERSION" >&2; exit 1; }; \
	NODE_VERSION=$$NODE_VERSION NPM_VERSION=$$NPM_VERSION PLAYWRIGHT_VERSION=$$PLAYWRIGHT_VERSION node -e ' \
	  const p = require("./package.json"), e = process.env, bad = []; \
	  if ((p.engines || {}).node !== e.NODE_VERSION) bad.push("engines.node is not " + e.NODE_VERSION); \
	  if (p.packageManager !== "npm@" + e.NPM_VERSION) bad.push("packageManager is not npm@" + e.NPM_VERSION); \
	  const pw = Object.assign({}, p.dependencies, p.devDependencies)["@playwright/test"]; \
	  if (pw !== undefined && pw !== e.PLAYWRIGHT_VERSION) bad.push("@playwright/test is not " + e.PLAYWRIGHT_VERSION); \
	  if (bad.length) { console.error("package.json: " + bad.join("; ")); process.exit(1); }'; \
	npm ci --no-audit >&2

# The stream targets keep stdout for the tar alone: everything else they run
# writes to stderr.
deps-tar:
	@$(MAKE) -s deps >&2
	@tar -cf - node_modules

lint typecheck test build:
	npm run $@

e2e:
	npx --no-install playwright install
	CORE_SERVER_DIR='$(CURDIR)/.core/server' npm run e2e

dist-version:
	@[ -n "$(VERSION)" ] || { echo "VERSION is not set (the release tag without its v)" >&2; exit 1; }

# A reproducible tarball of the build output: one top directory
# <WEB_NAME>-<VERSION>/, sorted, owner 0, mtime the commit's, gzip without a
# name or time.
dist: dist-version build
	@[ -d '$(DIST_DIR)' ] || { echo "$(DIST_DIR)/ does not exist after the build" >&2; exit 1; }; \
	n='$(WEB_NAME)-$(VERSION)'; t=$$(git log -1 --format=%ct); \
	mkdir -p build; rm -f "build/$$n.tar.gz" "build/$$n.tar.gz.sha256"; \
	tar --sort=name --owner=0 --group=0 --numeric-owner --mtime="@$$t" \
		--transform "s|^$(DIST_DIR)|$$n|" -cf - '$(DIST_DIR)' | gzip -9n > "build/$$n.tar.gz"; \
	( cd build && sha256sum "$$n.tar.gz" > "$$n.tar.gz.sha256" ); \
	cat "build/$$n.tar.gz.sha256" >&2

dist-tar:
	@[ -n "$(VERSION)" ] || { echo "VERSION is not set (the release tag without its v)" >&2; exit 1; }
	@$(MAKE) -s dist VERSION='$(VERSION)' >&2
	@tar -cf - -C build '$(WEB_NAME)-$(VERSION).tar.gz' '$(WEB_NAME)-$(VERSION).tar.gz.sha256'
