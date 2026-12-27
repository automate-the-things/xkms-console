# Desktop console: user guide

> **Status: NORMATIVE** · Scope: starting and connecting the desktop console · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

The desktop console shows the same screens as the [web console](../web-console/user.md), in its own window. There is no release yet. You need a binary built with `make desktop-build-gui`, and that target cannot run from published packages today: see [Build](engineering.md#build). Read the known gap in [Troubleshooting](#troubleshooting) first.

## Before you start

- Linux with WebKitGTK 4.1.
- One of these: the address of an xkmsd server, or an xkmsd configuration file on this machine.

## Connect to a server

```bash
XKMS_SERVER_URL=https://kms.example.com <install-dir>/xkms-console
```

To save the address, create the directory `$XDG_CONFIG_HOME/xkms-desktop` (usually `~/.config/xkms-desktop`) if it is missing, and write a file `bookmarks.json` in it:

```json
[{ "name": "production", "base_url": "https://kms.example.com" }]
```

To keep the list private, run `chmod 600` on the file. The application does not do that for a file you made yourself.

Then start in remote mode, with `XKMS_SERVER_URL` not set. The first entry is used:

```bash
XKMS_DESKTOP_MODE=remote <install-dir>/xkms-console
```

## Use it without a server

Leave `XKMS_SERVER_URL` and `XKMS_DESKTOP_MODE` unset:

```bash
XKMS_CONFIG=<install-dir>/xkmsd.yaml <install-dir>/xkms-console
```

The key service runs inside the application and stops when you close the window. You do not sign in; the sign-in screen can show for a moment at start. Without `XKMS_CONFIG` it reads `/etc/xkms/xkmsd.yaml`.

The window opens only after the key service has started. If the file sets `barrier.enabled` with the strategy `passphrase` (the default) or `shamir`, the key service waits to be unsealed, and the application has no screen for that. No window opens. The start fails after `barrier.sealed_window_timeout`, 15 minutes by default. For such a configuration, run xkmsd as a server and connect to it.

To change the connection, close the window and start again.

## Troubleshooting

Messages are printed in the terminal.

| Message or problem | What to do |
|---|---|
| `remote mode requires XKMS_SERVER_URL or a saved bookmark` | Set `XKMS_SERVER_URL`, or add a bookmark |
| `read bookmarks` or `decode bookmarks` | `bookmarks.json` cannot be read or is not a valid JSON list of bookmarks. Correct it, or set `XKMS_SERVER_URL`; the start then does not read the file |
| `resolve user config dir` or `create config dir` | The directory for `bookmarks.json` cannot be found or created. Check `$XDG_CONFIG_HOME` or `$HOME`, or set `XKMS_SERVER_URL` |
| `unknown XKMS_DESKTOP_MODE` | Use `remote` or `standalone` |
| `load standalone config` | Check that the file in `XKMS_CONFIG` exists, that you can read it and that it is a valid xkmsd configuration. The rest of the message says which |
| A message with `loopback:` | The key service inside the application could not start or stop. The rest of the message gives the cause |
| `barrier sealed; sealed-window listener up, waiting for unseal`, then no window, or an error with `sealed window` | The key service is sealed, and the application cannot unseal it. See [Use it without a server](#use-it-without-a-server) |
| `failed to init GTK` | The window system cannot be reached. Start the application in a graphical session |
| `wails run` | The window could not open or stopped with an error. The rest of the message gives the cause |
| `GUI support not compiled` | The binary has no window. Build it with `make desktop-build-gui` |
| The window opens but no screen can load data | A possible defect, not confirmed: the console may not use the address it was given, or the window may be blocked from calling the server. Without a server, also look in the terminal for `Failed to build REST server config`, `Failed to create REST server` or `REST server error`: the API of the key service did not start. Otherwise use the web console instead |
