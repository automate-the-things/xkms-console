# Desktop shell: engineering

> **Status: NORMATIVE** · Scope: `web/desktop` and its make targets · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

Design: [architecture.md](architecture.md).

## Build

The module is `github.com/jeremyhahn/go-xkms/web/desktop`. `web/desktop/go.mod` pins Go 1.27.4, go-xkms v0.67.0-alpha and Wails v2.17.1. The targets set `GOWORK=off`, so a parent `go.work` has no effect. CI runs none of them.

| Target | Needs | Result |
|---|---|---|
| `make desktop-lint` | Go | `gofmt` on every Go file of the module; `go vet` on the root package only, without build tags. Needs no bundle |
| `make desktop-stage` | `web/app/dist` | Replaces `web/dist` and `web/desktop/frontend/dist` with a copy of the bundle |
| `make desktop-test` | the bundle, Go, a C compiler for the race detector | `go test -race ./...` |
| `make desktop-build` | the bundle, Go | `bin/xkms-console`, without a window. The binary does not embed the bundle |
| `make desktop-build-gui` | the bundle, Go, cgo, WebKitGTK 4.1 | `bin/xkms-console`, with the window and the bundle. Tags: `desktop production webkit2_41` |

The last three run `desktop-stage` first. It fails when `web/app/dist/index.html` is missing. `npm run build` in `web/app` makes that file, and it needs both go-xkms npm packages, so these targets cannot run from published packages yet. See [Skips](../standalone-build/engineering.md#skips).

`web/dist` is where go-xkms embeds the same bundle in xkmsd. Both directories are ignored by git.

All three tags are needed. Without `production`, Wails returns an error at start. Without `webkit2_41`, it links WebKitGTK 4.0.

`go vet` leaves out the `frontend` package, because its `//go:embed all:dist` does not compile without a bundle. It also leaves out `gui_enabled.go`, which needs the `desktop` tag. `make desktop-test` runs only the small set of vet checks built into `go test` on `frontend`. No target vets `gui_enabled.go`.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `XKMS_DESKTOP_MODE` | `remote` when `XKMS_SERVER_URL` is set, else `standalone` | `remote` or `standalone`; any other value is an error |
| `XKMS_SERVER_URL` | the first saved bookmark | Base URL, in remote mode |
| `XKMS_CONFIG` | `/etc/xkms/xkmsd.yaml` | xkmsd configuration file, in standalone mode |

For these three, an empty variable counts as unset. There are no command-line flags.

`XKMS_DESKTOP_MODE` decides first: with `standalone`, `XKMS_SERVER_URL` is ignored. The shell does not check the form of the base URL. It passes it to the console as given.

In standalone mode go-xkms loads the file as xkmsd does: `XKMS_` variables for xkmsd settings override the file, even when they are empty, and the result must pass xkmsd's validation. The shell's engine then serves its API over REST only, on `127.0.0.1` and a free port, whatever host, port and protocols the file sets.

These settings of the file act differently in the shell, or stop it:

| Setting | Effect in the shell |
|---|---|
| `tls.enabled` | Required when the file enables any protocol other than `noise`, although the engine serves on `127.0.0.1` only. The base URL is then `https`, else `http` |
| `ca`, `tls.cert_file`, `tls.key_file` | With `tls.enabled`, the engine needs a CA or both files. xkmsd can start on a bootstrap certificate; the engine of the shell cannot. It logs `Failed to build REST server config` and the window opens without an API |
| `metrics.enabled` | Opens a second listener, plain HTTP without sign-in, on `127.0.0.1` at `metrics.port`. It has no default for `metrics.path`: without one the process crashes at start. When the port is in use, the engine logs `Metrics server error` and runs without metrics |
| `barrier.enabled` | With the strategy `passphrase` or `shamir`, the start waits for an unseal that the shell cannot give. See [Known gaps](architecture.md#known-gaps) |
| `cluster.enabled` | The engine does not start: the make targets do not set the go-xkms build tag `raft` |

## Bridge

`gui_enabled.go` binds one object. The console finds it as `window.go.main.bridge`.

| Method | Returns | Behaviour |
|---|---|---|
| `GetConnection()` | JSON text: `mode`, `base_url`, and `token` when there is one | `{}` when encoding fails |
| `ListBookmarks()` | A list of `name` and `base_url` | An empty list when the file cannot be read or decoded |
| `SaveBookmark(name, baseURL)` | An error or nothing | Changes the URL of the first bookmark with that name, or adds one at the end |

`bootstrapDesktop()` in `web/app/src/lib/desktop.ts` does nothing without the Wails runtime or the bridge, or when `GetConnection()` fails or returns invalid JSON. It returns `true` only when it set up a standalone session.

## Persistence

Bookmarks are a JSON list in `xkms-desktop/bookmarks.json` under the user configuration directory (`$XDG_CONFIG_HOME` on Linux). The shell creates the directory with mode `0700`, on read as well as on save, and the file with mode `0600`. It does not change the mode of a directory or file that already exists. A missing or empty file is an empty list.

The file has no version field. Saving rewrites the whole list, so fields the shell does not know are lost. The write is neither atomic nor locked: two running copies can overwrite each other's change.

## Errors

| Error | When |
|---|---|
| `ConfigError` | Unknown mode, no server URL in remote mode, a standalone configuration that cannot be loaded or is invalid, a bookmark store that cannot be read or written, or a window failure. `Unwrap` gives the cause |
| `loopback.LaunchError`, from go-xkms | The standalone engine cannot be built, started or stopped. The shell returns a build or start failure as it is. The REST server and the metrics listener start in the background: the engine only logs their failure, and the launch succeeds. The shell only logs a stop failure, as a warning, and the exit status does not change |
| `GUIUnavailableError` | The binary was built without the `desktop` tag |

The text of a `ConfigError` is `xkms-desktop: <reason>`, followed by the cause when there is one:

| Reason | From |
|---|---|
| `unknown XKMS_DESKTOP_MODE: <value>` | The mode |
| `remote mode requires XKMS_SERVER_URL or a saved bookmark` | No URL, and either no bookmark or a first bookmark with an empty `base_url` |
| `load standalone config` | The xkmsd configuration file |
| `resolve user config dir`, `create config dir` | The bookmark directory |
| `read bookmarks`, `decode bookmarks`, `encode bookmarks`, `write bookmarks` | The bookmark file |
| `wails run` | The window |

`run` logs an error that it meets itself, and `main` exits with status 1. An error of a bridge method does not stop the program. An engine that fails to start stops the program; there is no fallback to another mode.

## Invariants

- The engine is stopped on every way out of `run`, a window failure included. `run` returns its error and only `main` calls `os.Exit`, because `os.Exit` skips deferred calls. While the window is open, Wails turns Ctrl+C and SIGTERM into a normal close. Before that, while the engine starts, nothing handles these signals: the process ends at once and the engine is not stopped.
- The log line for a connection has the mode and base URL, never the token.
- A remote connection never carries a token.
- The connection is resolved once, before the window opens, and does not change while the program runs.

## Observability

Text logs go to standard error: `desktop remote mode` or `desktop standalone mode` with the base URL, `xKMS desktop started`, and the failures `failed to establish connection`, `desktop GUI exited with error` and `loopback engine shutdown error`. The first two carry the error as `error=`. go-xkms adds its launch line, `loopback engine launched`, to the same log. The shell logs at `info` and above, and no setting changes that.

The engine's server has its own logger, which writes to standard output. A few lines of the engine, such as `barrier sealed; sealed-window listener up, waiting for unseal`, go to standard error instead, in another format. The `logging` section of the xkmsd configuration sets the level and format of the server's logger. Both are required: without them the configuration is invalid and the shell does not start.

No bridge method logs its failures. `SaveBookmark()` returns its error to the console, so `encode bookmarks` and `write bookmarks` never reach the log.

## Tests

| File | Checks |
|---|---|
| `connection_test.go` | Remote mode takes the URL from `XKMS_SERVER_URL`. Remote mode without a URL or bookmark, and an unknown mode, return an error; the test does not check which one. Two bookmarks are saved and read back, and an empty store reads as an empty list |
| `main_test.go` | The cleanup runs once whether the window fails or succeeds. When no connection is made, neither the cleanup nor the window runs. `run` returns the error it met |
| `gui_disabled_test.go` | A build without the `desktop` tag returns an error |
| `frontend/embed_bundle_test.go`, `frontend/embed_screens_test.go` | The staged bundle has text from the current TPM policies and sign-in screens, and none from the old sign-in screen |

- The first three files run without a window and do not read the bundle; `make desktop-test` needs it all the same. `resolveConnectionFn` and `runGUIFn` are the seams that `main_test.go` replaces.
- The bridge methods in `gui_enabled.go` are not compiled by `make desktop-test`, which sets no build tag. `web/app/test/store_desktop.test.ts` covers the console's side of the bridge, and `web/app/test/store_sdkclient.test.ts` the choice of base URL and token. CI skips `web/app`, so it runs neither.
- No test checks which base URL the client uses after `setupAuth()` and `bootstrapDesktop()` run in the order of `main.ts`. The mock-API browser tests run that order with an empty `base_url`. No test covers a successful standalone launch from the shell.
- No test covers the default mode when `XKMS_DESKTOP_MODE` is unset, the first bookmark as the server URL, a bookmark file that cannot be read or decoded, or a standalone configuration that cannot be loaded.
