# Standalone build: architecture

> **Status: NORMATIVE** · Scope: how this repository builds, tests and releases without a go-xkms checkout · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

## Problem

The console was imported from go-xkms, where it built against sibling directories of the same tree. Here it must build from this repository and published artifacts alone, with the same tools on a workstation and in CI.

## Shape

- **Units.** The `Makefile` lists the web units and includes `build/web.mk`, which defines every web target. `web/app` is a GUI unit: it is built, tested and released unless it is skipped, as it is now. `test/integration/web` is a test unit: it is never released.
- **One toolchain image.** Node, npm, the Playwright system libraries and trivy are in one image, built from `build/docker/devcontainer/Dockerfile`. Its tag is a hash of its inputs, so a changed pin gives a new image.
- **Published dependencies.** go-xkms reaches this repository as npm packages from its releases, as a Go module from the module proxy, and as an xkmsd release binary, checked against a pinned SHA-256.
- **Named skips.** A unit that cannot build yet is skipped by a variable with a fixed reason. CI shows each skip as a notice.
- **Self-containment check.** `scripts/check-self-contained.mjs` fails when a dependency path leaves the repository or build output is tracked.

## Rejected alternatives

| Alternative | Reason |
|---|---|
| A git checkout, a `file:` path or a vendored copy in place of an unpublished package | It hides that the dependency is not published, and the build then depends on something outside this repository |
| Node and npm on the host | The versions would differ between machines. The image and `scripts/tool-pins.sh` hold them once |
| Go in the toolchain image | The image serves the web units only. The desktop targets run where Go is installed |

## Flow

1. CI computes the toolchain hash and finds or builds that image.
2. `deps` installs the packages, with network access.
3. `lint`, `typecheck`, `unit` and `build` run in the image without network access.
4. `e2e` downloads the pinned xkmsd and runs the browser tests, with network access. With no pinned version it does neither and succeeds.
5. `CI Gate` passes only when every other job does.
6. A `v*` tag on a commit of `main` runs the release: it builds each GUI unit that is not skipped and publishes its archive with a SHA-256 file.

## Trust boundaries

- The Node archives and the base image are pinned by SHA-256. CI refuses an xkmsd version without a pinned SHA-256. The lock files hold the npm package hashes.
- The Ubuntu packages in the image are not pinned. Two builds with the same hash can hold different versions of them.
- The image build runs the `playwright` npm package as root to install the browser libraries. The package is pinned by version, not by hash.
- trivy is pinned by version. Its archive is checked against the checksum file of the same release, so that check does not protect against a compromised release.
- `APT_PROXY` and `NPM_REGISTRY` reach the image build only as BuildKit secrets, never as arguments or layers.
- A tag whose commit is not on `main` cannot release.
- Commands in the toolchain image run as a non-root user, without Linux capabilities, and on a copy of the checkout.
- CI and the release find the published toolchain image by the hash of its inputs and pull it by the digest that the registry gives for that tag. The repository does not record the digest. When there is no such image, or the pull fails, the job builds the image from the checkout.
- Only a workflow run on `main` publishes the toolchain image, after a vulnerability scan.
- The CI, release and toolchain image workflows have no write permission by default. A job that writes gets only the write permission it needs. Their checkouts keep no credential.
- The release workflow builds the bundle without network access. It checks the files and their checksums before it publishes them.

## Current limits

- `web/app` is skipped with the reason `core-sdk-unpublished`. The pinned go-xkms release, v0.67.0-alpha, has neither npm package. Releases from v0.69.0-alpha on have `@go-xkms/sdk`; none has `@go-xkms/svelte-auth`.
- `CORE_SERVER_VERSION` is `none`, although go-xkms releases carry the xkmsd binary, so the CI `e2e` job runs no test. A pin alone is not enough: see [live-e2e](../live-e2e/engineering.md#state).
- No release is possible: `make dist` fails while every GUI unit is skipped.

## Not in scope

- The desktop shell is not built, tested or released by CI.
- The daemon that embeds the console is built in go-xkms.
