# Live-server tests: engineering

> **Status: NORMATIVE** · Scope: `test/integration/web`, the browser tests against a real xkmsd · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

These tests drive the console that a real xkmsd serves at `/ui/`. No API call is intercepted. The tests with a mocked API are in [web-console](../web-console/engineering.md#tests).

A server with a barrier starts sealed: it answers on its port, but it serves `/health` only after it is unsealed with the barrier's passphrase. In these tests the passphrase is the security officer PIN. An operator is a user account of the console.

## State

The suite is linted and type-checked; the command is in [Commands](#commands). The tests do not run from this repository, for two reasons.

- `CORE_SERVER_VERSION` in `scripts/core-pins.sh` is `none`, so the CI job skips it. The job's notice says that go-xkms publishes no server release. That is out of date: its releases carry `xkmsd-<version>-linux-amd64`. `make e2e` does not check that value: it starts the suite, which fails for the next reason.
- `run-server.sh` needs parts of go-xkms that this repository does not have:

| Needed | Used for |
|---|---|
| `build/docker/devcontainer/scripts/open-server-barrier.sh` | Unsealing the server, on every run |
| The make target `build-web` and the package `cmd/xkmsd` | Building the server, when `XKMS_XKMSD_BIN` is unset. go-xkms removed `build-web` in v0.68.0-alpha, so a current go-xkms checkout does not supply it |

CI installs the pinned server as `.core/server/xkmsd` and `make e2e` exports `CORE_SERVER_DIR`. `run-server.sh` does not read `CORE_SERVER_DIR`; it reads `XKMS_XKMSD_BIN`. A pin alone therefore does not make the suite run.

The server binary must have the console bundle embedded. The bundle is compiled in, not read at run time. A released xkmsd embeds the bundle committed in go-xkms, so a run against it tests that bundle and not the console in this checkout.

## Commands

Lint and type-check the suite, from the root of the repository. The [quick start](../../README.md#quick-start) says what you need:

```bash
make docker-build-toolchain
IN_IMAGE_NETWORK=bridge scripts/in-toolchain-image.sh "$(make -s toolchain-image)" \
  make deps lint typecheck
```

`make lint` and `make typecheck` do not start a server. `make typecheck` needs the packages that `make deps` installs, in the same command: without them it fails with `tsc: not found`.

`make e2e` starts the suite. It also needs the packages of `make deps` in the same command, and network access for the browsers. It fails today; [Output and errors](#output-and-errors) has the messages. The container sees only a copy of the checkout, so a binary for `XKMS_XKMSD_BIN` must be inside the checkout.

## Configuration

Read by `run-server.sh`:

| Variable | Default | Meaning |
|---|---|---|
| `XKMS_XKMSD_BIN` | unset: the script builds one | The xkmsd binary to run. A relative path starts at `test/integration/web` |
| `XKMS_SKIP_WEB_BUILD` | unset | `1` skips `make build-web` when `web/dist/index.html` exists. Read only when the script builds the server |
| `XKMS_TEST_SO_PIN` | a fixed test value | The security officer PIN of the throwaway server |

The server's settings are in [config.yaml](../../test/integration/web/config.yaml): REST on `127.0.0.1:18463` only, TLS with a certificate from a self-signed test CA, a passphrase barrier, a file datastore, the software backend, and WebAuthn with public registration. `ratelimit` and `metrics` are off. `config.yaml`, `playwright.config.ts` and `run-server.sh` each name the port. Do not set `XKMS_` variables for server settings: xkmsd reads them over `config.yaml`, and with another port the suite cannot reach the server.

## Run order

1. Playwright starts `run-server.sh`. It waits up to 180 seconds for `/health`.
2. When `XKMS_XKMSD_BIN` is unset, the script first runs `make build-web`, unless `XKMS_SKIP_WEB_BUILD` skips it, and then builds the server. This needs Node and npm for the bundle, and Go and a C compiler for the server. The toolchain image installs neither Go nor a C compiler by name, so a run there needs `XKMS_XKMSD_BIN`, set inside the command: `scripts/in-toolchain-image.sh` does not pass it on. The script then deletes the data of the last run under `.runtime/`.
3. `xkmsd init` creates the barrier, the administrator credential and the TLS certificate. The PIN is passed in the environment, not in the configuration file.
4. The server starts sealed, and `open-server-barrier.sh` unseals it. That script calls `curl`, which the toolchain image does not install by name.
5. When `/health` answers, Playwright starts the tests. `/ui/` can still answer 503 for a moment then, and the tests do not load a page again. A first test can fail for this reason.
6. The tests run with one worker and no retry. Each has 60 seconds.
7. After the tests, Playwright stops the script and the server. If the script exits by itself, it stops the server.

## Invariants

- Each run starts from empty state: Playwright never reuses a running server, and the script deletes the old data.
- A test that needs an operator registers its own, so no test depends on another.

## Output and errors

Playwright writes `test-results/` and an HTML report in `playwright-report/`, both ignored by git. A failed test leaves a screenshot. No trace is recorded: it is set for the first retry, and there are no retries.

`scripts/in-toolchain-image.sh` works on a copy, so these files do not come back from it. The CI job runs through that script and uploads nothing. Only the printed output remains.

Playwright shows the output of the script and the server in its own output. The script's own lines start with `[run-server]`, and those of the unseal step with `open-server-barrier:`. The server logs JSON at `info`, with some plain text lines between.

From this checkout, the script fails with one of these messages:

- `No rule to make target 'build-web'`, when `XKMS_XKMSD_BIN` is unset.
- `go: cannot find main module`, when it is unset and `XKMS_SKIP_WEB_BUILD` skips `make build-web`. The root of this repository is not a Go module. Without Go, the message is `go: command not found`.
- `open-server-barrier.sh: No such file or directory`, when it is set. The server has started by then, and the script stops it.

Playwright then prints `Process from config.webServer was not able to start` with the exit code of the script.

Two other messages come from the setup:

- `No such file or directory` after the value of `XKMS_XKMSD_BIN`: there is no file at that path. A relative path starts at `test/integration/web`.
- `https://localhost:18463/health is already used`: a server answers there already. Stop it. The `reuseExistingServer` that the message proposes breaks the first [invariant](#invariants).

`[run-server] web/dist/index.html missing after build-web; the UI would not be embedded` means that `make build-web` succeeded but left no bundle to embed. The script then exits with status 1.

The script stops at the first foreground command that fails. The server runs in the background, so its failure shows when the unseal step fails. If the script exits early, or `/health` does not answer within 180 seconds, build time included, Playwright stops and no test runs.

## Tests

| File | Covers |
|---|---|
| `tests/auth.spec.ts` | Register a passkey, sign out, sign in again; an unregistered email is rejected |
| `tests/key-lifecycle.spec.ts` | Generate, list, sign with and delete a key |

- `tests/support/operator.ts` gives each test that registers its own new operator.
- `tests/support/virtualAuthenticator.ts` adds a virtual passkey device through the Chrome DevTools Protocol, so the suite needs Chromium.
- The key test depends on the permissions that the server gives a newly registered operator. That has not been confirmed against a running server.
- `tests/key-lifecycle.spec.ts` follows an older layout. By the code, it stops after registration even with a server: a click on **Keys** in the menu opens the group and does not open the page. It also looks for **Sign** without opening the **Operations** tab, and for **Delete** on **Overview** instead of **Lifecycle**. `web/app/e2e/key-detail.spec.ts` follows the current layout, with a mocked API.
- The two test files cover passkey registration and sign-in, and one key. Certificate sign-in and the other views have no live test.
- `make typecheck` checks the types of these files, so it does not find a step that no longer fits the screens.

## npm scripts

In `test/integration/web`, `npm run <script>` runs these. All but `lint` need the installed packages. The Playwright scripts do not install a browser: run `install:browsers` first.

| Script | Runs |
|---|---|
| `lint` | The self-containment check and its tests |
| `typecheck` | `tsc --noEmit` |
| `e2e`, `e2e:headed`, `e2e:debug` | Playwright: headless, with a window, in the debugger |
| `install:browsers` | Installs Chromium |

`make e2e` first downloads the default browsers of the pinned Playwright, not only Chromium, and then runs `e2e`. It needs a network and the packages that `make deps` installs.

## Safety

The browser ignores certificate errors and runs with `--no-sandbox`. Both are for the throwaway server only. Never point the suite at a real server: it registers operators and creates and deletes keys.
