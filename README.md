# xkms-console

The web console and desktop console of [go-xkms](https://github.com/automate-the-things/go-xkms).

| Path |
|---|
| `web/app/` |
| `web/desktop/` |
| `test/integration/web/` |

The paths are the ones these directories have in go-xkms, so a change written there applies here unchanged. Build output is not kept in this repository.

## Provenance

Imported from go-xkms at commit `d4c3409e206559d40bcf8d9ff43b3d76e4950db2`. The history of these files before the import is in that repository.

## Status

Alpha. It builds and unit-tests from this repository alone: `make deps lint typecheck build test` (see `CLAUDE.md`, Build and test). The end-to-end tier against a running xkmsd is not wired yet.
