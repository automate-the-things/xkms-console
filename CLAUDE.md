# Agent Identity — load first

**This project's agent is [`.claude/agents/xkms-console.md`](.claude/agents/xkms-console.md).
Load it before doing anything else.** It is the ONLY identity used in this
repository: every session, teammate, or subagent working here — including
cross-repo visitors — assumes the `agent-xkms-console` identity for all git and
Gitea actions, exactly as if started locally in this project. The agent file
states where the signing key, token, and company standards live; the
handbook's conventions are the source of truth and are never duplicated here.

# Engineering Standards

All coding, testing, error, API, SDK, configuration, observability and
security standards live in the handbook and BIND this project — read
them there; never copy them here:

- `../handbook/software/conventions/clean-code.md` — Clean-code principles (all
  languages): KISS/DRY/YAGNI/Boy Scout as bounded here, naming, function
  shape, comments, absence and failure
- `../handbook/software/conventions/frontend.md` — frontend (the web console)
- `../handbook/software/conventions/go-style.md` — Go style (the desktop shell)
- `../handbook/software/conventions/testing-guidelines.md` — TDD, coverage, mutation
  verification, race/timing rules
- `../handbook/software/conventions/errors.md`, `api-conventions.md`,
  `sdk-conventions.md`, `configuration.md`, `observability.md`,
  `security-review.md`
- `../handbook/software/conventions/sdlc.md` — GitHub Flow, §2a local review before
  every push, merge + both-sided branch deletion

# Project: xkms-console

The web console and desktop console of go-xkms, imported at the paths they
have in go-xkms (see README, Provenance):

| Unit | Path | What it is |
|---|---|---|
| web console | `web/app/` | Svelte 5 SPA (vite, vitest, svelte-check, Playwright mock-API e2e) |
| desktop console | `web/desktop/` | Wails shell embedding the SPA (`frontend/dist`, staged by `make build-web`) |
| live e2e | `test/integration/web/` | Playwright against a running xkmsd |

## Build and test

The web units run through `build/web.mk` (handbook web templates v1.1,
verbatim; handbook `software/conventions/gui-projects.md`). The root
`Makefile` sets only its variables and defines none of its targets:

| Unit | Kind | Name | State |
|---|---|---|---|
| `web/app` | GUI unit | `xkms-console` | skipped: `core-sdk-unpublished` |
| `test/integration/web` | test unit | `xkms-console-e2e` | runs |

- `make web-check`, `make web-skips`, `make web-assets VERSION=<v>`,
  `make toolchain-hash` need no Node.
- `make deps`, `lint`, `typecheck`, `test`, `build`, `e2e`, `dist` run in the
  toolchain image (`make -s toolchain-image`); `lane-verify` runs them there.
  The Node, npm and Playwright pins are `scripts/tool-pins.sh`; each unit's
  `engines.node` and `packageManager` follow it.
- A `package-lock.json` changes only through `make lock` in the toolchain
  image.
- `@go-xkms/sdk` and `@go-xkms/svelte-auth` are pinned in
  `web/app/package.json` by their go-xkms release URLs
  (`go-xkms-<package>-<version>.tgz`). go-xkms publishes neither yet, so
  `web/app` is skipped (`WEB_SKIP.xkms-console`). Never a stand-in: no git
  checkout, `file:` path or vendored copy.
- The core server for e2e is `scripts/core-pins.sh`: `none` until go-xkms
  publishes `xkmsd-<version>-linux-amd64` with its `.sha256`.
- `scripts/check-self-contained.mjs` (run, with its tests, by each unit's
  `lint`) fails on a dependency path that leaves the repository and on
  tracked build output (`dist/`, `node_modules/`, `coverage/`, `.deps/`, `bin/`).

The desktop shell `web/desktop` is a Go module; the toolchain image has no
Go, so its targets are outside the template and outside CI:
`make desktop-lint`, `desktop-test`, `desktop-build`, `desktop-build-gui`
(cgo and WebKitGTK 4.1). They stage `web/app/dist` (build web/app first) and
take `github.com/jeremyhahn/go-xkms` from the module proxy at the version
`go.mod` pins (`GOWORK=off`); no `replace` onto a local path.
