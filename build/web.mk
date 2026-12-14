# web-make: v1.1.1. Copy VERBATIM to build/web.mk in a web project (handbook
# software/conventions/gui-projects.md §2). The project's Makefile sets the
# variables below, then `include build/web.mk`, and defines none of the
# targets below itself.
#
#   WEB_NAME        the repository name (required)
#   WEB_UNITS       the GUI units, `<directory>:<name>` each; default
#                   `.:$(WEB_NAME)`, one npm project at the root. Each unit
#                   has its own package.json and package-lock.json and is
#                   released as <name>-<version>.tar.gz; <name> is WEB_NAME
#                   or begins with `$(WEB_NAME)-`
#   WEB_TEST_UNITS  npm projects that hold only tests, `<directory>:<name>`
#                   each; default none. deps, lint, typecheck and e2e run in
#                   them; test, build and dist do not
#   WEB_SKIP.<name> skips that unit in every target, with one named reason:
#                   core-sdk-unpublished (the core project publishes no SDK
#                   package). No other value is accepted
#   DIST_DIR        the build output directory inside each unit; default dist
#
# Each unit's package.json defines the scripts lint and typecheck; a GUI
# unit also test and build. e2e runs in each unit whose package.json defines
# an e2e script, and fails when no unit that runs defines one.
#
# Targets that need no Node (the runner, a lane with no Docker):
#   web-check       the unit lists, names, skips and lock files are valid
#   web-name        WEB_NAME
#   web-skips       one line per skipped unit, `<name>: <reason>`
#   web-assets      the release asset names for VERSION, one per line
#   toolchain-hash  the content hash of the toolchain image's inputs
#   toolchain-image <WEB_NAME>-toolchain:<hash>
#   docker-build-toolchain  builds it; APT_PROXY and NPM_REGISTRY from the
#                   caller's environment reach the build only as BuildKit
#                   secrets
# Targets run inside the toolchain image, per unit that is not skipped:
#   deps            the pins agree with each package.json, then `npm ci`
#   deps-tar        `deps`, with every unit's node_modules as one tar stream
#                   on stdout (CI)
#   lock            `npm install --package-lock-only` (network): the one way
#                   a package-lock.json changes
#   lint, typecheck, test, build        `npm run <target>`
#   e2e             the Playwright browsers of the pinned release, then
#                   `npm run e2e` with CORE_SERVER_DIR (the unpacked core
#                   server release CI puts in .core/server) and the
#                   scripts/core-pins.sh values in the environment
#   dist            build/<name>-<VERSION>.tar.gz and its .sha256, per GUI
#                   unit
#   dist-tar        `dist`, with those files as one tar stream on stdout (CI)

ifndef WEB_NAME
$(error WEB_NAME is not set: the Makefile sets it to the repository name before `include build/web.mk`)
endif
WEB_UNITS ?= .:$(WEB_NAME)
WEB_TEST_UNITS ?=
DIST_DIR ?= dist
TOOLCHAIN_DOCKERFILE := build/docker/devcontainer/Dockerfile
TOOLCHAIN_INPUTS := $(TOOLCHAIN_DOCKERFILE) scripts/tool-pins.sh scripts/install-trivy.sh .trivy-version
TOOLCHAIN_HASH := $(shell cat $(TOOLCHAIN_INPUTS) 2>/dev/null | sha256sum | cut -c1-16)
TOOLCHAIN_IMAGE := $(WEB_NAME)-toolchain:$(TOOLCHAIN_HASH)
BASE_IMAGE := $(shell . ./scripts/tool-pins.sh && printf '%s' "$$BASE_IMAGE")

# The one named reason a unit may be skipped for.
WEB_SKIP_REASON.core-sdk-unpublished := the core project publishes no SDK package

unit_name = $(word 2,$(subst :, ,$(1)))
unit_dir = $(word 1,$(subst :, ,$(1)))
unit_on = $(if $(WEB_SKIP.$(call unit_name,$(1))),,$(1))
GUI_ON := $(strip $(foreach u,$(WEB_UNITS),$(call unit_on,$(u))))
TEST_ON := $(strip $(foreach u,$(WEB_TEST_UNITS),$(call unit_on,$(u))))
ALL_ON := $(GUI_ON) $(TEST_ON)
GUI_DIRS := $(foreach u,$(GUI_ON),$(call unit_dir,$(u)))
ALL_DIRS := $(foreach u,$(ALL_ON),$(call unit_dir,$(u)))
SKIPPED := $(strip $(foreach u,$(WEB_UNITS) $(WEB_TEST_UNITS),$(if $(call unit_on,$(u)),,$(call unit_name,$(u)))))
SKIP_VARS := $(filter WEB_SKIP.%,$(.VARIABLES))

.PHONY: web-check web-name web-skips web-assets toolchain-hash toolchain-image docker-build-toolchain deps deps-tar lock lint typecheck test build e2e dist dist-version dist-tar

web-check:
	@bad=0; err() { echo "web.mk: $$*" >&2; bad=1; }; names=; dirs=; \
	for u in $(WEB_UNITS) $(WEB_TEST_UNITS); do \
	  case "$$u" in *:*:*|:*|*:) err "unit '$$u' is not <directory>:<name>"; continue;; *:*) ;; *) err "unit '$$u' is not <directory>:<name>"; continue;; esac; \
	  d=$${u%%:*}; n=$${u#*:}; \
	  case "/$$d/" in //*|*/../*) err "unit directory '$$d' is not inside the repository";; esac; \
	  case " $$names " in *" $$n "*) err "unit name '$$n' is used twice";; esac; \
	  case " $$dirs " in *" $$d "*) err "unit directory '$$d' is used twice";; esac; \
	  names="$$names $$n"; dirs="$$dirs $$d"; \
	done; \
	for u in $(WEB_UNITS); do n=$${u#*:}; \
	  case "$$n" in '$(WEB_NAME)'|'$(WEB_NAME)'-*) ;; *) err "GUI unit name '$$n' is not $(WEB_NAME) or $(WEB_NAME)-<unit>";; esac; \
	done; \
	for v in $(SKIP_VARS); do n=$${v#WEB_SKIP.}; \
	  case " $$names " in *" $$n "*) ;; *) err "$$v names no unit";; esac; \
	done; \
	$(foreach v,$(SKIP_VARS),$(if $(WEB_SKIP_REASON.$($(v))),,err "$(v) is '$($(v))', not core-sdk-unpublished";)) \
	for d in $(ALL_DIRS); do \
	  for f in package.json package-lock.json; do [ -f "$$d/$$f" ] || err "$$d/$$f is missing"; done; \
	done; \
	exit $$bad

web-name:
	@echo '$(WEB_NAME)'

web-skips:
	@:$(foreach v,$(SKIP_VARS),; echo '$(patsubst WEB_SKIP.%,%,$(v)): $(WEB_SKIP_REASON.$($(v)))')

web-assets: dist-version
	@:$(foreach u,$(GUI_ON),; echo '$(call unit_name,$(u))-$(VERSION).tar.gz'; echo '$(call unit_name,$(u))-$(VERSION).tar.gz.sha256')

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

# The pins in scripts/tool-pins.sh against the running toolchain and each
# unit's package.json: engines.node is the Node pin, packageManager is
# npm@<pin>, and @playwright/test, when present, is exactly the Playwright
# pin. Every message goes to stderr.
#
# PIN_CHECK_JS is the per-unit check, `node -e` with the unit directory as
# its argument. It is one line of JavaScript: make hands a backslash-newline
# inside a quoted recipe string to the shell, and the shell to node, as is.
# It holds no single quote and no dollar sign.
PIN_CHECK_JS := const f = process.argv[1] + "/package.json", p = require(require("path").resolve(f)), e = process.env, bad = [];
PIN_CHECK_JS += if ((p.engines || {}).node !== e.NODE_VERSION) bad.push("engines.node is not " + e.NODE_VERSION);
PIN_CHECK_JS += if (p.packageManager !== "npm@" + e.NPM_VERSION) bad.push("packageManager is not npm@" + e.NPM_VERSION);
PIN_CHECK_JS += const pw = Object.assign({}, p.dependencies, p.devDependencies)["@playwright/test"];
PIN_CHECK_JS += if (pw !== undefined && pw !== e.PLAYWRIGHT_VERSION) bad.push("@playwright/test is not " + e.PLAYWRIGHT_VERSION);
PIN_CHECK_JS += if (bad.length) { console.error(f + ": " + bad.join("; ")); process.exit(1); }

deps: web-check
	@. ./scripts/tool-pins.sh; \
	[ "$$(node --version)" = "v$$NODE_VERSION" ] || { echo "node $$(node --version) is not the pin v$$NODE_VERSION: run in the toolchain image" >&2; exit 1; }; \
	[ "$$(npm --version)" = "$$NPM_VERSION" ] || { echo "npm $$(npm --version) is not the pin $$NPM_VERSION" >&2; exit 1; }; \
	$(foreach n,$(SKIPPED),echo "skip $(n): $(WEB_SKIP_REASON.$(WEB_SKIP.$(n)))" >&2;) \
	for d in $(ALL_DIRS); do \
	  node -e '$(PIN_CHECK_JS)' "$$d" || exit 1; \
	  ( cd "$$d" && npm ci --no-audit ) >&2 || exit 1; \
	done

# The stream targets keep stdout for the tar alone: everything else they run
# writes to stderr. No unit that runs gives an empty tar.
deps-tar:
	@$(MAKE) -s deps >&2
	@tar -cf - $(if $(ALL_DIRS),$(patsubst ./%,%,$(addsuffix /node_modules,$(ALL_DIRS))),-T /dev/null)

lock: web-check
	@for d in $(ALL_DIRS); do ( cd "$$d" && npm install --package-lock-only --no-audit ) >&2 || exit 1; done

lint typecheck:
	@for d in $(ALL_DIRS); do echo "== $$d: npm run $@" >&2; ( cd "$$d" && npm run $@ ) || exit 1; done

test build:
	@for d in $(GUI_DIRS); do echo "== $$d: npm run $@" >&2; ( cd "$$d" && npm run $@ ) || exit 1; done

e2e:
	@. ./scripts/core-pins.sh; export CORE_SERVER_DIR='$(CURDIR)/.core/server'; ran=0; \
	for d in $(ALL_DIRS); do \
	  ( cd "$$d" && node -e 'process.exit((require("./package.json").scripts || {}).e2e ? 0 : 1)' ) || continue; \
	  echo "== $$d: npm run e2e" >&2; \
	  ( cd "$$d" && npx --no-install playwright install && npm run e2e ) || exit 1; ran=1; \
	done; \
	[ -z '$(strip $(ALL_DIRS))' ] || [ $$ran = 1 ] || { echo "no unit defines an e2e script" >&2; exit 1; }

dist-version:
	@[ -n "$(VERSION)" ] || { echo "VERSION is not set (the release tag without its v)" >&2; exit 1; }

# A reproducible tarball of each GUI unit's build output: one top directory
# <name>-<VERSION>/, sorted, owner 0, mtime the commit's, gzip without a
# name or time.
dist: dist-version build
	@[ -n '$(GUI_ON)' ] || { echo "no GUI unit to release: every unit is skipped" >&2; exit 1; }; \
	t=$$(git log -1 --format=%ct); mkdir -p build; \
	for u in $(GUI_ON); do d=$${u%%:*}; n="$${u#*:}-$(VERSION)"; \
	  [ -d "$$d/$(DIST_DIR)" ] || { echo "$$d/$(DIST_DIR)/ does not exist after the build" >&2; exit 1; }; \
	  rm -f "build/$$n.tar.gz" "build/$$n.tar.gz.sha256"; \
	  tar -C "$$d" --sort=name --owner=0 --group=0 --numeric-owner --mtime="@$$t" \
	    --transform "s|^$(DIST_DIR)|$$n|" -cf - '$(DIST_DIR)' | gzip -9n > "build/$$n.tar.gz" || exit 1; \
	  ( cd build && sha256sum "$$n.tar.gz" > "$$n.tar.gz.sha256" ); \
	  cat "build/$$n.tar.gz.sha256" >&2; \
	done

dist-tar: dist-version
	@$(MAKE) -s dist VERSION='$(VERSION)' >&2
	@tar -cf - -C build $(foreach u,$(GUI_ON),'$(call unit_name,$(u))-$(VERSION).tar.gz' '$(call unit_name,$(u))-$(VERSION).tar.gz.sha256')
