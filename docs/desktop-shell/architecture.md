# Desktop shell: architecture

> **Status: NORMATIVE** · Scope: `web/desktop`, the Wails application that embeds the web console · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

## Problem

An operator needs the console without a browser and, on a single machine, without a separate server process.

## Shape

One Go binary, built with the window, holds the web console bundle and opens it in a native window. It works in one of two modes:

| Mode | Engine | Sign-in |
|---|---|---|
| `remote` | An xkmsd elsewhere, by URL | The console's own sign-in |
| `standalone` | go-xkms in the same process, on a loopback address | A token made at each launch; no sign-in step |

The window needs cgo and WebKit, so it is behind the `desktop` build tag. A binary without the tag holds no bundle. It resolves the connection, then reports that it has no GUI. This keeps the connection code buildable and testable without WebKit.

## Rejected alternatives

| Alternative | Reason |
|---|---|
| The window in every build, without a build tag | It needs cgo and WebKit. The connection code could then not be built or tested without them |

## Components

| Part | Owner | Role |
|---|---|---|
| `web/desktop/main.go` | here | Chooses the mode, starts and stops the engine |
| `web/desktop/connection.go` | here | The connection and the saved bookmarks |
| `web/desktop/gui_enabled.go` | here | The window and the calls bound for the console |
| `web/desktop/frontend` | here | Embeds the console bundle |
| `web/app/src/lib/desktop.ts` | here | The console's side of the bridge |
| `web/app/src/stores/sdkClient.ts` | here | The console's API client; chooses its base URL and token |
| `pkg/config`, `pkg/server/loopback` | go-xkms | Loads the server configuration, runs the engine |

The shell imports those two go-xkms packages and no other. It does not import the go-xkms Go SDK itself. The console makes its API calls through `@go-xkms/sdk`. The shell draws no screen of its own.

## Data flow

1. The shell resolves a connection: a mode, a base URL and, in standalone mode, a token. In standalone mode it starts the engine in this step, so no window exists until the engine is up.
2. The window loads the embedded console.
3. The console calls the bound `GetConnection()` and stores the base URL and, in standalone mode, the token on `window`.
4. In standalone mode the console marks itself signed in, which also writes the token to the web view's local storage under `xkms_token`. It sends the token as its bearer.
5. When the window closes, or Wails returns an error, the shell stops the engine.

API calls are meant to go from the web view straight to the engine, over HTTP or HTTPS. They do not pass through the bridge. See [Known gaps](#known-gaps).

The console does not wait for step 3 before it draws. The sign-in screen can show until the bridge answers.

## Trust boundaries

- The standalone token has the Admin role of the engine's system tenant. The Go code never writes it to a file and never logs it. The console keeps it in the web view's local storage. Everything that runs in the window can read it.
- Bookmarks hold a name and a URL, never a credential. The shell creates the file readable only by its owner. It does not change the mode of a file that already exists.
- The shell performs no cryptography. The engine does, in go-xkms.
- In standalone mode the API listens only on 127.0.0.1, on a port that the system chooses. The token is 32 random bytes.
- With `metrics.enabled` in the configuration file, the engine also serves metrics over plain HTTP on 127.0.0.1, at `metrics.port`.
- In remote mode the shell passes a URL and no token. The operator signs in to that xkmsd.
- When the shell cannot resolve a connection, the launch ends with an error. It does not fall back to the other mode.

## Known gaps

- **The engine address may reach the console too late.** `web/app/src/main.ts` calls `setupAuth()` first. That creates the API client, which fixes its base URL to the page address. `bootstrapDesktop()` sets the engine's base URL afterwards, and nothing rebuilds the client. By the code, desktop API calls then go to the page address, not the engine. This comes from reading the code; it has not been confirmed in a running application.
- **The web view may block calls to the engine.** The page has its own origin, `wails://wails` on Linux, so calls to the engine are cross-origin. go-xkms sends no CORS headers unless `cors.enabled` is set, and accepts only `http` and `https` origins there. This also comes from reading the code and is not confirmed.
- **A sealed engine cannot be unsealed from the console.** With `barrier.enabled` and the strategy `passphrase`, which is the default, or `shamir`, the engine waits at every start to be unsealed. The window is not open yet, and the shell has no prompt. After `barrier.sealed_window_timeout`, 15 minutes by default, the launch fails. With the value `0`, `none` or `disabled` it waits without limit.
- **The web view may refuse the engine's certificate.** With `tls.enabled`, the standalone base URL is `https`. The shell does nothing to make the web view trust that certificate, and gives it no client certificate. This comes from reading the code and is not confirmed.
- **A failed API start does not stop the launch.** The engine starts its REST server in the background and only logs a failure there. The window then opens without an API. This comes from reading the code and is not confirmed.
- **No screen manages bookmarks.** The shell binds `ListBookmarks` and `SaveBookmark`; the console calls neither.

## Not in scope

- Choosing a server from inside the window. The connection is fixed at launch.
- Packaging, signing and automatic update. `make desktop-build-gui` gives a bare binary.
