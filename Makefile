# Makefile for xkms-console: the web console and desktop console of go-xkms.
#
# The web units run through build/web.mk (handbook web templates v1.1,
# verbatim): make web-check, deps, lint, typecheck, test, build, e2e, dist and
# the toolchain targets. The units:
#
#   web/app               GUI unit xkms-console, the Svelte console. Skipped:
#                         go-xkms publishes no SDK package (@go-xkms/sdk,
#                         @go-xkms/svelte-auth) yet
#   test/integration/web  test unit xkms-console-e2e, the live-server
#                         Playwright suite
#
# web/desktop, the Wails desktop shell, is a Go module: the web toolchain image
# carries no Go, so its targets below are not template targets and run only
# where Go is installed. They embed the web/app bundle, so they need
# web/app/dist (`npm run build` in web/app) first.

WEB_NAME := xkms-console
WEB_UNITS := web/app:xkms-console
WEB_TEST_UNITS := test/integration/web:xkms-console-e2e
WEB_SKIP.xkms-console := core-sdk-unpublished

include build/web.mk

# ------------------------------------------------------------------------------
# The desktop shell (Go, outside the web toolchain image)
# ------------------------------------------------------------------------------
GO ?= go
DESKTOP_DIR := web/desktop
DESKTOP_DIST := $(DESKTOP_DIR)/frontend/dist
WEB_APP_DIST := web/app/dist
WEB_DIST := web/dist
BIN_DIR := bin
# The desktop module resolves its dependencies on its own, never through a
# go.work in a parent directory.
GO_ENV := GOWORK=off

.PHONY: desktop-stage desktop-lint desktop-test desktop-build desktop-build-gui clean

# The same bundle is staged where go-xkms embeds it (web/dist, the daemon's ui
# tag) and where the desktop shell embeds it.
desktop-stage:
	@[ -f $(WEB_APP_DIST)/index.html ] || { echo "$(WEB_APP_DIST)/index.html is missing: build web/app first" >&2; exit 1; }
	rm -rf $(WEB_DIST) $(DESKTOP_DIST)
	mkdir -p $(WEB_DIST) $(DESKTOP_DIST)
	cp -r $(WEB_APP_DIST)/. $(WEB_DIST)/
	cp -r $(WEB_APP_DIST)/. $(DESKTOP_DIST)/

# go vet compiles the embed package, which needs a staged bundle; vet the
# package that does not embed it.
desktop-lint:
	@u=$$(cd $(DESKTOP_DIR) && gofmt -l .); [ -z "$$u" ] || { echo "gofmt: $$u" >&2; exit 1; }
	cd $(DESKTOP_DIR) && $(GO_ENV) $(GO) vet .

desktop-test: desktop-stage
	cd $(DESKTOP_DIR) && $(GO_ENV) $(GO) test -race ./...

# Without the GUI tag: no cgo or WebKit.
desktop-build: desktop-stage
	@mkdir -p $(BIN_DIR)
	cd $(DESKTOP_DIR) && $(GO_ENV) $(GO) build -o $(CURDIR)/$(BIN_DIR)/xkms-console .

# The Wails desktop console: cgo and WebKitGTK 4.1.
desktop-build-gui: desktop-stage
	@mkdir -p $(BIN_DIR)
	cd $(DESKTOP_DIR) && CGO_ENABLED=1 $(GO_ENV) $(GO) build -tags "desktop production webkit2_41" -o $(CURDIR)/$(BIN_DIR)/xkms-console .

clean:
	rm -rf $(BIN_DIR) $(WEB_DIST) $(DESKTOP_DIST) $(WEB_APP_DIST) web/app/coverage .core
	rm -rf web/app/node_modules test/integration/web/node_modules
