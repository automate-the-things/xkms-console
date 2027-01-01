# xkms-console

The web console and the desktop console of [go-xkms](https://github.com/automate-the-things/go-xkms), the key management service. Both run the same Svelte single-page application, which calls the xkmsd REST API. The desktop console connects to a remote xkmsd or runs the go-xkms engine in its own process. Operators use it to manage keys, certificates, TPM policies, secrets, users and tenants.

| Path | What it is |
|---|---|
| `web/app/` | The web console: a Svelte 5 application, with its unit tests and browser tests against a mocked API |
| `web/desktop/` | The desktop console: a Wails shell in Go that embeds the web console |
| `test/integration/web/` | Browser tests against a running xkmsd |
| `Makefile`, `build/`, `scripts/` | The build targets, the toolchain image and the tool pins |

Build output is not kept in this repository. The REST API, the key service and the source of the two npm packages that the console uses, `@go-xkms/sdk` and `@go-xkms/svelte-auth`, belong to go-xkms.

## Status

Alpha. There is no release.

| Part | State |
|---|---|
| `web/app` | Not built, linted, type-checked or tested by the build targets or CI. It pins `@go-xkms/sdk` and `@go-xkms/svelte-auth` from the go-xkms release v0.67.0-alpha, which has neither package. Releases from v0.69.0-alpha on have `@go-xkms/sdk`; none has `@go-xkms/svelte-auth` |
| `test/integration/web` | Linted and type-checked. The tests themselves do not run |
| `web/desktop` | Not covered by CI. All its targets except `make desktop-lint` need the `web/app` bundle, which cannot be built from published packages today. By the code, its window may fail to reach the server; see [Known gaps](docs/desktop-shell/architecture.md#known-gaps) |

**`make build` and `make test` do nothing today.** `web/app` is the only unit they cover and it is skipped, so both exit 0 without building or testing anything and print no notice. A green run says nothing about `web/app`. `make web-skips` prints the skipped units and the reason. Its text, `the core project publishes no SDK package`, is fixed and out of date; the table has the current state.

## Features

This is what the code does. The console cannot be built from published packages today; see [Status](#status). What a user sees depends on their role and on the server. Some actions run at once, without a question first: rotate or delete a key, delete a FROST key, revoke a TPM policy, remove a vault factor, and disable or delete a user. The [user guide](docs/web-console/user.md) has the steps. The [specification](docs/SPEC.md) says what each feature must do and which parts are open.

- **Sign-in**: passkey or enrolled certificate; create an account with a passkey when the server allows it.
- **Navigation**: a menu that follows the role and the server's features, search, a dashboard, and a dark and a light theme. Certificate Authority, TPM Policies and Platform Secrets follow the server only, so they can be in the menu when the role cannot use them.
- **Keys**: generate, import, rotate and delete; sign, verify, encrypt, decrypt, wrap, derive, attest, export and copy to another backend. The list shows only the first page of each backend, and opens only the first of two keys with the same ID.
- **Image signing keys**: bind a key to a repository and find the key for a repository. The key ID must be typed.
- **FROST threshold keys**: list, import, verify a signature and delete. Generate fails today, and the console cannot sign with these keys.
- **Certificates**: list by expiry, download the chain or the TLS bundle, and delete.
- **Certificate authority**: issue a certificate, sign a CSR, revoke, check whether a certificate is revoked, and download the CA certificate, its chain and the CRL. Issue does not return the private key.
- **TPM policies**: create, verify, revoke and delete a policy, bind a key to it, and rotate the policy authority. After a revoke, a policy with PCR values can be approved again only outside the console.
- **Password vault**: open it with a passphrase, a passkey, the xKey browser extension or a recovery code; add, show and delete entries. Entries cannot be edited.
- **Platform secrets, OIDC credentials and SSH keys**: store and reveal secrets, keep logins and copy their tokens, generate and delete SSH keys.
- **Users**: enable, disable and delete; view roles and passkeys; bind a certificate. Creating a user fails today.
- **Tenants**: list; set quotas, entitlements and the TPM mode. Creating a tenant fails with go-xkms v0.68.0-alpha and later. The current quotas and entitlements are not shown, and a tenant cannot be deleted.
- **System**: view the backends and settings, and manage the PIN of a backend. The PIV page fails today: xkmsd does not start its PIV support.
- **Desktop console**: the same screens in a window of their own, for a remote xkmsd or for a go-xkms engine inside the application. See its [user guide](docs/desktop-shell/user.md).

## Install

There is no release, package or image of the console yet, and it cannot be built from published packages today. See [Status](#status).

The web console has no install step of its own: xkmsd has a bundle compiled in and serves it at `/ui/`. A released xkmsd has the bundle that is committed in go-xkms, not the console in this checkout. The [user guide](docs/web-console/user.md) starts from that address.

| Part | What it needs |
|---|---|
| Web console | A running xkmsd. To build it: both go-xkms npm packages, which are not both published |
| Desktop console | Linux with WebKitGTK 4.1, and an xkmsd address or an xkmsd configuration file. To build it: the web console bundle, a C compiler, the WebKitGTK 4.1 development files and Go at the version in `web/desktop/go.mod` |
| Checks in this repository | Docker; see [Quick start](#quick-start) |

## Quick start

You need Docker with BuildKit, GNU make, git, bash, GNU tar and `sha256sum`, on amd64 or arm64. Node, npm and the browser libraries are in the toolchain image. Both commands need network access.

The console cannot be started from published packages today. In the root of a normal clone, not a linked git worktree, build the toolchain image and run what is active, the lint and type check of `test/integration/web`:

```bash
make docker-build-toolchain
IN_IMAGE_NETWORK=bridge scripts/in-toolchain-image.sh "$(make -s toolchain-image)" \
  make deps lint typecheck
```

The script runs the command in a copy of the checkout, so the files it writes do not come back to your working tree. `make deps` prints `skip xkms-console: the core project publishes no SDK package`. That is expected.

The image name holds a hash of the files that define the image. After a change to one of them, such as `scripts/tool-pins.sh`, build the image again.

## Configuration

### Desktop console

An empty variable counts as unset. Details are in [its document](docs/desktop-shell/engineering.md#configuration).

| Variable | Purpose | Default | Required | Source |
|---|---|---|---|---|
| `XKMS_DESKTOP_MODE` | `remote` or `standalone` | `remote` when `XKMS_SERVER_URL` is set, else `standalone` | no | environment |
| `XKMS_SERVER_URL` | Address of the xkmsd, in remote mode | the first saved bookmark | in remote mode without a bookmark | environment |
| `XKMS_CONFIG` | xkmsd configuration file, in standalone mode | `/etc/xkms/xkmsd.yaml` | no | environment |

### Build and tests

`XKMS_DEV_API`, `BASE_URL` and `PW_WORKERS` apply to npm scripts in `web/app`, whose packages cannot be installed today. The variables of the live-server tests are in [their document](docs/live-e2e/engineering.md#configuration), and the Makefile variables in [the build document](docs/standalone-build/engineering.md#makefile-variables).

| Variable | Purpose | Default | Required | Source |
|---|---|---|---|---|
| `VERSION` | Version of the console archive, for `make dist`, `make dist-tar` and `make web-assets` | none, the target fails. While `web/app` is skipped, `make dist` and `make dist-tar` also fail with a version, and `make web-assets` prints nothing | for those targets | command line or environment |
| `APT_PROXY` | Package proxy for `make docker-build-toolchain` | none | no | environment |
| `NPM_REGISTRY` | npm registry for `make docker-build-toolchain` | `https://registry.npmjs.org/` | no | environment |
| `IN_IMAGE_NETWORK` | Network of `scripts/in-toolchain-image.sh`: `none` or `bridge` | `none` | `bridge` for `make deps`, `make lock` and `make e2e` | environment |
| `GO` | The Go command for the `desktop-*` targets | `go` | no | command line or environment |
| `XKMS_DEV_API` | The xkmsd that the development server (`npm run dev`) forwards API calls to | `https://localhost:8443` | no | environment |
| `BASE_URL` | An already running console for the mocked browser tests | none, the tests use a development server on port 5180 and start it if needed | no | environment |
| `PW_WORKERS` | Parallel workers of the mocked browser tests; ignored when `CI` is set, which gives 1 | `4` | no | environment |

`scripts/in-toolchain-image.sh` reads more variables, for the limits, user, caches and proxies of the container. None is required; they are in [the build document](docs/standalone-build/engineering.md#targets-that-run-in-the-toolchain-image).

## Documentation

- [Specification](docs/SPEC.md): what the project does, and the state of each feature
- [Roadmap](ROADMAP.md): the order of the features
- Web console: [user guide](docs/web-console/user.md), [architecture](docs/web-console/architecture.md), [engineering](docs/web-console/engineering.md)
- Desktop console: [user guide](docs/desktop-shell/user.md), [architecture](docs/desktop-shell/architecture.md), [engineering](docs/desktop-shell/engineering.md)
- Build: [architecture](docs/standalone-build/architecture.md), [engineering](docs/standalone-build/engineering.md)
- Live-server tests: [engineering](docs/live-e2e/engineering.md)
- In go-xkms, at the pinned version v0.67.0-alpha: [the REST API the console uses](https://github.com/automate-the-things/go-xkms/blob/v0.67.0-alpha/docs/web-console/api.md), [xkmsd configuration](https://github.com/automate-the-things/go-xkms/blob/v0.67.0-alpha/docs/xkmsd-configuration/user.md), [`@go-xkms/sdk`](https://github.com/automate-the-things/go-xkms/blob/v0.67.0-alpha/sdk/ts/README.md), [`@go-xkms/svelte-auth`](https://github.com/automate-the-things/go-xkms/blob/v0.67.0-alpha/sdk/ts/svelte-auth/README.md)

## Development

See what is skipped (needs neither Docker nor Node):

```bash
make web-skips
```

The targets for the toolchain image are run as in [Quick start](#quick-start).

The desktop console needs Go, at the version in `web/desktop/go.mod` or later, with `gofmt` on the `PATH`. The first run downloads the Go modules:

```bash
make desktop-lint
```

The other desktop targets are in [the desktop engineering document](docs/desktop-shell/engineering.md).

## License

xkms-console is dual-licensed: the GNU Affero General Public License, version 3 only (`AGPL-3.0-only`, see [LICENSE](LICENSE)), or a commercial license from Automate The Things, LLC (see [LICENSE-COMMERCIAL.md](LICENSE-COMMERCIAL.md)). [NOTICE](NOTICE) lists the third-party components.
