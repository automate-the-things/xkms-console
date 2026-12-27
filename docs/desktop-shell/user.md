# Desktop console: user guide

> **Status: NORMATIVE** · Scope: starting and connecting the desktop console · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

The desktop console shows the same screens as the [web console](../web-console/user.md), in its own window. There is no release yet. You need a binary built with `make desktop-build-gui`, which writes `bin/xkms-console`, and that target cannot run from published packages today: see [Build](engineering.md#build). The examples below call the directory that holds the binary `<install-dir>`. Read the known gap in [Troubleshooting](#troubleshooting) first.

## Before you start

- Linux with WebKitGTK 4.1, in a graphical session.
- To connect to a server: its address, and an account on it. You sign in in the window, as in the [web console](../web-console/user.md#sign-in).
- To use it without a server: an xkmsd configuration file that you can read. The key service keeps its data under the `datastore.path` of that file, so you need write access there. Some settings act differently in the application or stop it: see [Configuration](engineering.md#configuration).

## Connect to a server

```bash
XKMS_SERVER_URL=https://kms.example.com <install-dir>/xkms-console
```

The window opens on the console's sign-in screen. Sign in with your account on that server.

To save the address, write a file `bookmarks.json` in the directory `$XDG_CONFIG_HOME/xkms-desktop`, or `~/.config/xkms-desktop` when `XDG_CONFIG_HOME` is not set. Create the directory if it is missing:

```json
[{ "name": "production", "base_url": "https://kms.example.com" }]
```

To keep the list private, run `chmod 600` on the file. The application does not do that for a file you made yourself.

Then start in remote mode, with `XKMS_SERVER_URL` not set. The `base_url` of the first entry is used, and it must not be empty:

```bash
XKMS_DESKTOP_MODE=remote <install-dir>/xkms-console
```

## Use it without a server

The window opens only after the key service has started. Until then, Ctrl+C ends the application at once, without stopping the key service.

Leave `XKMS_SERVER_URL` and `XKMS_DESKTOP_MODE` unset:

```bash
XKMS_CONFIG=<install-dir>/xkmsd.yaml <install-dir>/xkms-console
```

The key service runs inside the application and stops when you close the window. You do not sign in; the sign-in screen can show for a moment at start. Without `XKMS_CONFIG` it reads `/etc/xkms/xkmsd.yaml`.

If the file sets `barrier.enabled` with the strategy `passphrase` (the default) or `shamir`, the key service waits to be unsealed, and the application has no screen for that. No window opens. The start fails after `barrier.sealed_window_timeout`, 15 minutes by default. For such a configuration, run xkmsd as a server and connect to it.

To change the connection, close the window and start again.

## Troubleshooting

Messages are printed in the terminal. When the application cannot start, it prints one log line with `error="xkms-desktop: <message>"` and exits with status 1. The cause follows the message, after a colon.

| Message or problem | What to do |
|---|---|
| `remote mode requires XKMS_SERVER_URL or a saved bookmark` | Set `XKMS_SERVER_URL`, or add a bookmark with a `base_url` |
| `read bookmarks` or `decode bookmarks` | `bookmarks.json` cannot be read or is not a valid JSON list of bookmarks. Correct it, or set `XKMS_SERVER_URL`; the start then does not read the file |
| `resolve user config dir` or `create config dir` | The directory for `bookmarks.json` cannot be found or created. Set `$HOME` or `$XDG_CONFIG_HOME`, check that you can write there, or set `XKMS_SERVER_URL` |
| `unknown XKMS_DESKTOP_MODE` | Use `remote` or `standalone` |
| `load standalone config` | Check that the file in `XKMS_CONFIG` exists, that you can read it and that it is a valid xkmsd configuration. The rest of the message says which. `open /etc/xkms/xkmsd.yaml: no such file or directory` means that `XKMS_CONFIG` is not set. After `invalid configuration:` it names the setting to correct |
| A message with `loopback:` | The key service inside the application could not start or stop. The rest of the message gives the cause |
| `barrier sealed; sealed-window listener up, waiting for unseal`, then no window, or an error with `sealed window` | The key service is sealed, and the application cannot unseal it. See [Use it without a server](#use-it-without-a-server) |
| `failed to init GTK` | The window system cannot be reached. Start the application in a graphical session |
| `wails run` | The window could not open or stopped with an error. The rest of the message gives the cause |
| `GUI support not compiled; rebuild with -tags desktop` | The binary has no window. The `desktop` tag alone is not enough: build it with `make desktop-build-gui` |
| The window opens but no screen can load data | A possible defect, not confirmed: the console may not use the address it was given, or the window may be blocked from calling the server. Without a server, also look in the terminal for `Failed to build REST server config`, `Failed to create REST server` or `REST server error`: the API of the key service did not start. Otherwise use the web console instead |
