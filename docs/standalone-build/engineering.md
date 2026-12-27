# Standalone build: engineering

> **Status: NORMATIVE** · Scope: build targets, pins, skips, the self-containment check, CI jobs · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

Design: [architecture.md](architecture.md).

## Makefile variables

| Variable | Value | Meaning |
|---|---|---|
| `WEB_NAME` | `xkms-console` | Prefix of the unit, image and release names |
| `WEB_UNITS` | `web/app:xkms-console` | GUI units, as `<directory>:<name>` |
| `WEB_TEST_UNITS` | `test/integration/web:xkms-console-e2e` | Test units |
| `WEB_SKIP.xkms-console` | `core-sdk-unpublished` | Skips the unit, with its reason |
| `DIST_DIR` | `dist`, the default of `build/web.mk` | Build output directory inside each GUI unit |

`build/web.mk` is a verbatim template. Set variables in the `Makefile`; do not edit the template.

## Targets that need no Node

| Target | Result |
|---|---|
| `make web-check` | Fails on a malformed or duplicate unit, a directory outside the repository, a GUI unit name without the `WEB_NAME` prefix, an unknown skip name or reason, or an active unit without `package.json` or `package-lock.json` |
| `make web-name` | Prints `WEB_NAME` |
| `make web-skips` | Prints each skipped unit and the text of its reason. For `core-sdk-unpublished` that is `the core project publishes no SDK package`. The text is fixed by the template and is out of date: `@go-xkms/sdk` is published, `@go-xkms/svelte-auth` is not |
| `make web-assets VERSION=<v>` | Prints the release file names; nothing while every GUI unit is skipped. Fails without `VERSION` |
| `make toolchain-hash` | Prints the hash of the image inputs |
| `make toolchain-image` | Prints `xkms-console-toolchain:<hash>` |
| `make docker-build-toolchain` | Builds that image. Reads the optional `APT_PROXY` and `NPM_REGISTRY` and passes them as build secrets |

The hash covers the Dockerfile, `scripts/tool-pins.sh`, `scripts/install-trivy.sh` and `.trivy-version`.

## Targets that run in the toolchain image

Each target runs for every unit that is not skipped.

| Target | Units | What it does |
|---|---|---|
| `make deps` | all | Checks the pins, then `npm ci`. Needs network |
| `make deps-tar` | all | `deps`, then every `node_modules` as one tar stream on standard output, for CI |
| `make lock` | all | Rewrites `package-lock.json`. Needs network. The only way a lock file changes |
| `make lint`, `make typecheck` | all | `npm run <target>` |
| `make test`, `make build` | GUI units | `npm run <target>` |
| `make e2e` | units with an `e2e` script | Installs the Playwright browsers, then `npm run e2e`. Needs network. Does not check `CORE_SERVER_VERSION` |
| `make dist VERSION=<v>` | GUI units | `build/<name>-<v>.tar.gz` and its `.sha256`. The same build output and commit give the same archive. Fails while every GUI unit is skipped |
| `make dist-tar VERSION=<v>` | GUI units | `dist`, with the files as one tar stream, for CI |

Run them through the script:

```bash
IN_IMAGE_NETWORK=bridge scripts/in-toolchain-image.sh "$(make -s toolchain-image)" make deps lint typecheck
```

The script copies the checkout into the container. Files written there do not come back: a lock file from `make lock` or an archive from `make dist` is lost unless the command also writes it to standard output, as `deps-tar` and `dist-tar` do. To get a new lock file, write it to a file outside the checkout, then copy it into place:

```bash
IN_IMAGE_NETWORK=bridge scripts/in-toolchain-image.sh "$(make -s toolchain-image)" \
  'make -s lock && cat test/integration/web/package-lock.json' > /tmp/package-lock.json
```

`make lint` and `make dist` call git in the container. In a linked git worktree, `.git` is a file that names a directory outside the copy, so git fails there. Use a normal clone.

The script reads these variables. It checks the form of each one except `CI_STACK_PREFIX` and stops with status 2 when it is wrong. It reads `CI_GO_CACHE_DIR` only with `CI_CACHE=on`.

| Variable | Default | Meaning |
|---|---|---|
| `IN_IMAGE_NETWORK` | `none` | `none` or `bridge` |
| `IN_IMAGE_CPUS` | the CPU limit of the container the script runs in, rounded up, else the output of `nproc` | CPU limit |
| `IN_IMAGE_MEMORY` | the memory limit of the container the script runs in, else `8g` | Memory limit, without swap: a number of bytes, or a number with `m` or `g` |
| `IN_IMAGE_UID` | `10001` | User and group ID in the container; `0` is refused |
| `IN_IMAGE_SCRATCH` | `/var/tmp` | Directory for temporary files in the container, an absolute path |
| `CI_CACHE` | `on` | `on` keeps Go caches between runs, `off` uses none |
| `CI_CACHE_CLASS` | `pr` | `pr`, `mq` or `main`: which set of cache volumes to use |
| `CI_GO_CACHE_DIR` | unset | A host directory, as an absolute path, for the caches in place of Docker volumes. The script creates `gobuild`, `golangci` and `gomod` there and changes their owner to `IN_IMAGE_UID` |
| `CI_STACK_PREFIX` | `<checkout directory name>-ci-` | Prefix of the container and volume names |

The command runs in `sh`. Of the caller's own variables, `CI` reaches it. Set any other variable inside the command. With `bridge`, the script also uses these when they are set, and does not check them:

| Variable | Default | Meaning |
|---|---|---|
| `DEVCACHE_GOPROXY` | unset | A Go module proxy to try before `https://proxy.golang.org`; the command sees both in `GOPROXY` |
| `GOPRIVATE` | unset | Passed on: the Go module paths that do not use the proxy |
| `GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_0`, `GIT_CONFIG_VALUE_0` | unset | Passed on: one git configuration entry |
| `TRIVY_DB_REPOSITORY`, `TRIVY_JAVA_DB_REPOSITORY`, `TRIVY_INSECURE` | unset | Passed on: the trivy settings for its database downloads |

The web targets do not use Go, so the Go settings change nothing for them.

`make clean` removes `bin/`, the three bundle directories, `web/app/coverage`, `.core/` and each `node_modules`. It leaves the archives in `build/` and the Playwright reports. The `desktop-*` targets are in [desktop-shell](../desktop-shell/engineering.md).

## Pins

| File | Holds |
|---|---|
| `scripts/tool-pins.sh` | Node, with its SHA-256 for each architecture; npm; Playwright; the base image digest |
| `.trivy-version` | trivy |
| `scripts/core-pins.sh` | The xkmsd release for the live tests |
| `web/app/package.json` | The go-xkms npm packages |
| `web/desktop/go.mod` | The go-xkms Go module |

`make deps` fails when the running Node or npm, or an active unit's `engines.node`, `packageManager` or `@playwright/test`, differs from `scripts/tool-pins.sh`.

`scripts/core-pins.sh` exports:

| Variable | Now | Meaning |
|---|---|---|
| `CORE_REPO` | `automate-the-things/go-xkms` | Repository of the release |
| `CORE_SERVER_VERSION` | `none` | Release version without its `v`; `none` skips the CI `e2e` job for every unit, so also the mocked-API tests of `web/app` once its skip is removed |
| `CORE_SERVER_ASSET` | `xkmsd-${CORE_SERVER_VERSION}-linux-amd64` | Release file name |
| `CORE_SERVER_SHA256_X64` | empty | SHA-256 of that file |

## Skips

`core-sdk-unpublished` is the only accepted reason. A skipped unit is left out of every target in the table above, `deps` and `lock` included. `make test` and `make build` then run nothing and succeed.

`web/app/package.json` pins the go-xkms release v0.67.0-alpha, which has neither npm package. `@go-xkms/sdk` is in the releases from v0.69.0-alpha on; `@go-xkms/svelte-auth` is in none.

Before the skip on `web/app` is removed:

1. go-xkms publishes a release with both `@go-xkms/sdk` and `@go-xkms/svelte-auth`, and `web/app/package.json` pins it.
2. `make lock` rewrites `web/app/package-lock.json`. The lock file has no entry for either package today, so `npm ci` would refuse it.
3. `web/app/test/lockfile_registry.test.ts` accepts the release URLs. It allows only `https://registry.npmjs.org/` today.
4. `web/app/test/embedded_bundle.test.ts` runs after a build and `make desktop-stage`, or stops reading `web/dist` and `web/desktop/frontend/dist`. Neither directory is tracked.

## Self-containment check

```bash
node scripts/check-self-contained.mjs [repo-root]
```

It exits with an error on any of these:

- a `file:` or `link:` dependency or override that leaves the repository, or that names nothing tracked; a path under `.deps/` passes
- a `replace` in a `go.mod` onto a local path with no tracked `go.mod`; a path under `.deps/` passes
- a tracked file under `dist/`, `node_modules/`, `coverage/`, `.deps/` or the root `bin/`

The `lint` script of each unit runs it. The `lint` script of `test/integration/web` also runs `scripts/check-self-contained.test.mjs`. While `web/app` is skipped, the check runs once per `make lint`, over the whole repository.

Those tests are the only ones that CI runs today. They cover a `file:` dependency that leaves the repository, is absolute or names nothing tracked; the `.deps/` and tracked-directory exceptions; `replace` lines in a `go.mod`; and tracked output under `dist/`, `node_modules/`, `.deps/` and the root `bin/`. They do not cover the command itself, with its `git ls-files` call and exit status, a failing `link:`, an override, or a tracked file under `coverage/`.

The check does not look at a dependency given as a git or web address or as a bare path such as `../x`, nor inside a nested `overrides` object.

## CI

[ci.yml](../../.github/workflows/ci.yml) runs on pull requests to `main`, on pushes to `main`, in the merge queue and by hand:

| Job | Runs | Network |
|---|---|---|
| `toolchain` | Finds or builds the image | yes |
| `deps` | `make deps-tar` | yes |
| `lint`, `typecheck`, `build` | The target of the same name | no |
| `unit` | `make test` | no |
| `e2e` | Verifies and installs `.core/server/xkmsd`, then `make e2e`. With the pin at `none` it does neither, prints a notice and succeeds | yes |
| `ci-gate`, shown as `CI Gate` | Fails unless every job above succeeded | no |

[toolchain-image.yml](../../.github/workflows/toolchain-image.yml) publishes the image to ghcr.io on a push to `main` or a manual run on `main`, when no image with that hash is there. [release.yml](../../.github/workflows/release.yml) builds a `v<version>` tag whose commit is on `main`, compares the files with `make web-assets`, and creates the GitHub release.

[code-review.yml](../../.github/workflows/code-review.yml) reviews pull requests. It starts [code-review-claude.yml](../../.github/workflows/code-review-claude.yml) when the review route chooses Claude, when Codex is unavailable, or when the repository has no Codex token budget left or set. That workflow can also be started by hand, but it reviews only a head that the route or a Codex-unavailable marker gives to Claude. [failure-issue.yml](../../.github/workflows/failure-issue.yml) is called by `toolchain-image.yml` only. It keeps one open issue while publishing fails and closes it at the next successful run.

The image is scanned before it is published, and a critical or high finding that has a fix stops it. `scripts/npm-tar-exception.json` excepts the findings in the `tar` package that npm bundles. `scripts/trivy-npm-tar-exception.py` fails the scan once an npm release requires a fixed `tar`, and when it has findings to except but cannot read the npm registry. `scripts/ci-image-history.sh` then refuses an image whose history or configuration holds a private address, an internal address of the runner or a credential. It names the history entry or the configuration, never the value.

`ci.yml` does not scan for vulnerabilities. When it builds the image itself, it runs only `scripts/ci-image-history.sh` before it passes the image to the other jobs as a workflow artifact. A finding in a changed image therefore first shows on `main`, in `toolchain-image.yml`.

## Invariants

- `lint`, `typecheck`, `unit` and `build` run without network access in CI.
- The local tag of the toolchain image is the hash of its inputs. The published tag is `<hash>-main`.
- A test unit is never in a release.
- `make web-check`, and so `make deps` and `make lock`, refuses a skip reason that `build/web.mk` does not know. The other targets do not check it.

## Error semantics

A wrong pin or an unknown skip reason stops `make deps`, a checksum mismatch stops the image build or the CI `e2e` job, and a missing build output stops `make dist`. Two paths succeed without work: a named skip and, in CI, `CORE_SERVER_VERSION=none`. CI prints a notice for the skip in the `deps` job and for the pin in the `e2e` job. The `unit` and `build` jobs print none.
