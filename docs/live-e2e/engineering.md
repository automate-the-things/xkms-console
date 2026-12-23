# Live-server tests: engineering

> **Status: NORMATIVE** · Scope: `test/integration/web`, the browser tests against a real xkmsd · Last verified: 2026-12-23
> Conflicts with this document are defects. Fix them here first.

These tests drive the console that a real xkmsd serves at `/ui/`. No API call is intercepted. The tests with a mocked API are in [web-console](../web-console/engineering.md#tests).

## State

The suite is linted and type-checked. It does not run from this repository, for two reasons.

- `CORE_SERVER_VERSION` in `scripts/core-pins.sh` is `none`, so the CI job skips it. `make e2e` does not check that value: it starts the suite, which fails for the next reason.
- `run-server.sh` needs parts of go-xkms that this repository does not have:

| Needed | Used for |
|---|---|
| `build/docker/devcontainer/scripts/open-server-barrier.sh` | Unsealing the server, on every run |
| The make target `build-web` and the package `cmd/xkmsd` | Building the server, when `XKMS_XKMSD_BIN` is unset |

CI installs the pinned server as `.core/server/xkmsd` and `make e2e` exports `CORE_SERVER_DIR`. `run-server.sh` does not read `CORE_SERVER_DIR`; it reads `XKMS_XKMSD_BIN`. A pin alone therefore does not make the suite run.

The server binary must have the console bundle embedded. The bundle is compiled in, not read at run time.

## Configuration

Read by `run-server.sh`:

| Variable | Default | Meaning |
|---|---|---|
| `XKMS_XKMSD_BIN` | unset: the script builds one | The xkmsd binary to run |
| `XKMS_SKIP_WEB_BUILD` | unset | `1` skips `make build-web` when `web/dist/index.html` exists. Read only when the script builds the server |
| `XKMS_TEST_SO_PIN` | a fixed test value | The security officer PIN of the throwaway server |

The server's settings are in [config.yaml](../../test/integration/web/config.yaml): REST on the loopback address only, TLS with a certificate from a self-signed test CA, a passphrase barrier, a file datastore, the software backend, and WebAuthn with public registration. `ratelimit` and `metrics` are off.

## Run order

1. Playwright starts `run-server.sh`. It waits up to 180 seconds for `/health`.
2. The script deletes the data of the last run under `.runtime/`.
3. `xkmsd init` creates the barrier, the administrator credential and the TLS certificate. The PIN is passed in the environment, not in the configuration file.
4. The server starts sealed, and the script unseals it.
5. The tests run with one worker and no retry.

Playwright never reuses a running server, so each run starts from empty state.

## Tests

| File | Covers |
|---|---|
| `tests/auth.spec.ts` | Register a passkey, sign out, sign in again; an unregistered email is rejected |
| `tests/key-lifecycle.spec.ts` | Generate, list, sign with and delete a key |

- `tests/support/operator.ts` gives each test that registers its own new operator.
- `tests/support/virtualAuthenticator.ts` adds a virtual passkey device through the Chrome DevTools Protocol, so the suite needs Chromium.
- The key test depends on the permissions that the server gives a newly registered operator. That has not been confirmed against a running server.

## npm scripts

| Script | Runs |
|---|---|
| `lint` | The self-containment check and its tests |
| `typecheck` | `tsc --noEmit` |
| `e2e`, `e2e:headed`, `e2e:debug` | Playwright: headless, with a window, in the debugger |
| `install:browsers` | Installs Chromium |

## Safety

The browser ignores certificate errors and runs with `--no-sandbox`. Both are for the throwaway server only. Never point the suite at a real server: it registers operators and creates and deletes keys.
