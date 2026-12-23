# xkms-console

The web console and the desktop console of [go-xkms](https://github.com/automate-the-things/go-xkms), the key management service. Both run the same Svelte single-page application, which calls the xkmsd REST API. The desktop console connects to a remote xkmsd or runs the go-xkms engine in its own process. Operators use it to manage keys, certificates, TPM policies, secrets, users and tenants.

| Path | What it is |
|---|---|
| `web/app/` | The web console: a Svelte 5 application, with its unit tests and browser tests against a mocked API |
| `web/desktop/` | The desktop console: a Wails shell in Go that embeds the web console |
| `test/integration/web/` | Browser tests against a running xkmsd |
| `Makefile`, `build/`, `scripts/` | The build targets, the toolchain image and the tool pins |

The three console directories live only in this repository; go-xkms does not carry them. Build output is not kept in this repository.

## Status

Alpha. There is no release.

| Part | State |
|---|---|
| `web/app` | Not built, linted, type-checked or tested by the build targets or CI. It pins `@go-xkms/sdk` and `@go-xkms/svelte-auth` from the go-xkms release v0.67.0-alpha, which has neither package. Releases from v0.69.0-alpha on have `@go-xkms/sdk`; none has `@go-xkms/svelte-auth` |
| `test/integration/web` | Linted and type-checked. The tests themselves do not run |
| `web/desktop` | Not covered by CI. All its targets except `make desktop-lint` need the `web/app` bundle, which cannot be built from published packages today |

**`make build` and `make test` do nothing today.** `web/app` is the only unit they cover and it is skipped, so both exit 0 without building or testing anything and print no notice. A green run says nothing about `web/app`. `make web-skips` prints the skipped units and the reason.

## Features

This is what the code of the web console does. It cannot be built from published packages today; see [Status](#status). What a user sees depends on their role and on the server. The [user guide](docs/web-console/user.md) has the steps.

- **Sign-in**: passkey or enrolled certificate; create an account with a passkey when the server allows it.
- **Navigation**: a menu with only the pages the user may open, search, a dashboard, and a dark and a light theme.
- **Keys**: generate, import, rotate and delete; sign, verify, encrypt, decrypt, wrap, derive, attest and copy to another backend. The list shows only the first page of each backend, and opens only the first of two keys with the same ID.
- **Image signing keys**: bind a key to a repository and find the key for a repository. The key ID must be typed.
- **FROST threshold keys**: list, import, verify a signature and delete. Generate fails today, and the console cannot sign with these keys.
- **Certificates**: list by expiry, download the chain or the TLS bundle, and delete.
- **Certificate authority**: issue a certificate, sign a CSR, revoke, and download the CA certificate and the CRL. Issue does not return the private key.
- **TPM policies**: create, verify, revoke and delete a policy, bind a key to it, and rotate the policy authority. After a revoke, a policy with PCR values can be approved again only outside the console.
- **Password vault**: open it with a passphrase, a passkey, the xKey browser extension or a recovery code; add, show and delete entries. Entries cannot be edited.
- **Platform secrets, OIDC credentials and SSH keys**: store and reveal secrets, keep logins and copy their tokens, generate and delete SSH keys.
- **Users**: enable, disable and delete; view roles and passkeys; bind a certificate. Creating a user fails today.
- **Tenants**: list; set quotas, entitlements and the TPM mode. Creating a tenant fails with go-xkms v0.68.0-alpha and later. The current quotas and entitlements are not shown, and a tenant cannot be deleted.
- **System**: view the backends, PIV slots and settings, and manage the PIN of a backend.

## Install

There is no release, package or image yet, and the console cannot be built from published packages today. See [Status](#status).

## Quick start

You need Docker, GNU make, git and bash. Node, npm and the browser libraries are in the toolchain image.

The console cannot be started from published packages today. Build the toolchain image and run what is active, the lint and type check of `test/integration/web`:

```bash
make docker-build-toolchain
IN_IMAGE_NETWORK=bridge scripts/in-toolchain-image.sh "$(make -s toolchain-image)" \
  make deps lint typecheck
```

The script runs the command in a copy of the checkout, so the files it writes do not come back to your working tree.

## Configuration

The last three apply to npm scripts in `web/app`, whose packages cannot be installed today. The variables of the live-server tests are in [their document](docs/live-e2e/engineering.md#configuration). The desktop console's variables are in [its document](docs/desktop-shell/engineering.md#configuration). `scripts/in-toolchain-image.sh` reads more settings, for its limits and caches; the script describes them.

| Variable | Purpose | Default | Required | Source |
|---|---|---|---|---|
| `VERSION` | Version of the console archive, for `make dist`, `make dist-tar` and `make web-assets` | none, the target fails | for those targets | command line or environment |
| `APT_PROXY` | Package proxy for `make docker-build-toolchain` | none | no | environment |
| `NPM_REGISTRY` | npm registry for `make docker-build-toolchain` | `https://registry.npmjs.org/` | no | environment |
| `IN_IMAGE_NETWORK` | Network of `scripts/in-toolchain-image.sh`: `none` or `bridge` | `none` | `bridge` for `make deps`, `make lock` and `make e2e` | environment |
| `GO` | The Go command for the `desktop-*` targets | `go` | no | command line or environment |
| `XKMS_DEV_API` | The xkmsd that the development server (`npm run dev`) forwards API calls to | `https://localhost:8443` | no | environment |
| `BASE_URL` | An already running console for the mocked browser tests | none, the tests use a development server on port 5180 and start it if needed | no | environment |
| `PW_WORKERS` | Parallel workers of the mocked browser tests; ignored when `CI` is set, which gives 1 | `4` | no | environment |

## Documentation

- [Specification](docs/SPEC.md): what the project does and the state of each feature
- Web console: [user guide](docs/web-console/user.md), [architecture](docs/web-console/architecture.md), [engineering](docs/web-console/engineering.md)
- Desktop console: [user guide](docs/desktop-shell/user.md), [architecture](docs/desktop-shell/architecture.md), [engineering](docs/desktop-shell/engineering.md)
- Build: [architecture](docs/standalone-build/architecture.md), [engineering](docs/standalone-build/engineering.md)
- Live-server tests: [engineering](docs/live-e2e/engineering.md)
- The console in go-xkms: [its documents there](https://github.com/automate-the-things/go-xkms/tree/main/docs/web-console)

## Development

See what is skipped (needs neither Docker nor Node):

```bash
make web-skips
```

The targets for the toolchain image are run as in [Quick start](#quick-start).

The desktop console needs Go, at the version in `web/desktop/go.mod`:

```bash
make desktop-lint
```

The other desktop targets are in [the desktop engineering document](docs/desktop-shell/engineering.md).

## License

AGPL-3.0. See [LICENSE](LICENSE).
