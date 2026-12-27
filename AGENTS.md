# xkms-console

The web console and desktop console of go-xkms. Both run the same Svelte bundle, a client of the xkmsd REST API. The desktop console connects to a remote xkmsd or runs the go-xkms engine in its own process. `AGENTS.md` and this file are mirrors: edit them together.

Read [docs/SPEC.md](docs/SPEC.md) first, then the feature's folder under `docs/`, then the code.

| Path | What it is | Document |
|---|---|---|
| `web/app/` | Svelte 5 SPA: Vite, Vitest, svelte-check, Playwright against a mocked API | [docs/web-console](docs/web-console/architecture.md) |
| `web/desktop/` | Wails shell in Go that embeds the SPA | [docs/desktop-shell](docs/desktop-shell/architecture.md) |
| `test/integration/web/` | Playwright against a running xkmsd | [docs/live-e2e](docs/live-e2e/engineering.md) |
| `Makefile`, `build/`, `scripts/` | Build targets, toolchain image, pins | [docs/standalone-build](docs/standalone-build/engineering.md) |

## Ownership

- Owns the console screens, the desktop shell and their tests.
- Delegates every key operation, every authorization decision and all key storage to go-xkms: a running xkmsd, or the engine that the desktop shell starts from the go-xkms module. The console hides or disables controls; the server decides.
- Delegates the API client to `@go-xkms/sdk` and the token and passkey handling to `@go-xkms/svelte-auth`. A missing call is added in go-xkms, never here.
- Never ships a server route, an SDK client, a copy of go-xkms or tracked build output.

## Dependency boundary

- `web/app` takes `@go-xkms/sdk` and `@go-xkms/svelte-auth` by their go-xkms release URLs, pinned in `web/app/package.json`. Never a stand-in: no git checkout, `file:` path or vendored copy.
- No view builds a request path. All calls go through `getSDKClient()` in `web/app/src/stores/sdkClient.ts`.
- `web/desktop` takes `github.com/jeremyhahn/go-xkms` from the module proxy at the version in its `go.mod`. No `replace` onto a local path; the targets set `GOWORK=off`.

## Units and skips

The root `Makefile` sets the variables of `build/web.mk`, which is a shared template: never edit it here.

| Unit | Kind | Name | State |
|---|---|---|---|
| `web/app` | GUI unit | `xkms-console` | skipped: `core-sdk-unpublished`. The pinned go-xkms release, v0.67.0-alpha, has neither npm package. Releases from v0.69.0-alpha on have `@go-xkms/sdk`; none has `@go-xkms/svelte-auth` |
| `test/integration/web` | test unit | `xkms-console-e2e` | `deps`, `lint` and `typecheck` run; `e2e` is skipped in CI while `CORE_SERVER_VERSION` is `none`. `make e2e` itself does not check that value, and fails |

While `web/app` is skipped, `make test` and `make build` do nothing, print no notice and exit 0; `make dist` fails. A green run says nothing about `web/app`.

## Commands

- No Node needed: `make web-check`, `web-name`, `web-skips`, `web-assets VERSION=<v>`, `toolchain-hash`, `toolchain-image`, `clean`.
- `make docker-build-toolchain` builds the toolchain image.
- In the toolchain image: `make deps`, `lock`, `lint`, `typecheck`, `test`, `build`, `e2e`, `dist`. Use `scripts/in-toolchain-image.sh "$(make -s toolchain-image)" <command>`; `deps`, `lock` and `e2e` also need `IN_IMAGE_NETWORK=bridge`. The script works on a copy: files written there, a new lock file included, do not come back. So run `deps` in the same command as a target that needs the packages, for example `make deps typecheck`.
- With Go installed, outside CI: `make desktop-lint`, `desktop-test`, `desktop-build`, `desktop-build-gui` (cgo and WebKitGTK 4.1). All but `desktop-lint` first run `desktop-stage`, which copies `web/app/dist` into place and fails without it. That bundle cannot be built from published packages today, so only `desktop-lint` runs.

## Hazards

- `scripts/tool-pins.sh` holds the Node, npm, Playwright and base image pins. Each unit's `package.json` repeats the first three, and `make deps` fails when an active unit disagrees.
- A `package-lock.json` changes only through `make lock` in the toolchain image. `make lock` leaves a skipped unit alone.
- The xkmsd pin for the live tests is `scripts/core-pins.sh`. It is `none`, although go-xkms releases carry `xkmsd-<version>-linux-amd64` with its `.sha256`.
- `scripts/check-self-contained.mjs` fails on a dependency path that leaves the repository and on tracked build output. Each unit's `lint` runs it; the `lint` of `test/integration/web` also runs its tests and those of `scripts/check-bundle.mjs`, which checks a built bundle: see [docs/console-package](docs/console-package/engineering.md).
- `web/app/src/main.ts` calls `setupAuth()`, which creates the API client, before `bootstrapDesktop()` reads the server address. By the code, the desktop console's API calls then go to the page address and not to the server that the shell names. No run has confirmed this.
- The live tests need files that this repository does not have. See [docs/live-e2e](docs/live-e2e/engineering.md) before you change them.
- The repository is public. No internal host, address or workstation path in code, documents or commits.
