# xkms-console specification

> **Status: NORMATIVE** · Scope: xkms-console, the web console and the desktop console of go-xkms · Last verified: 2026-12-23
> Conflicts with this document are defects. Fix them here first.

## Purpose

xkms-console is the graphical interface of go-xkms, the key management service.
It holds a Svelte single-page web console and a Wails desktop shell that embeds the same bundle.
It is a client of the xkmsd REST API and reaches it through the go-xkms TypeScript SDK.
Operators use it to manage keys, certificates, TPM policies, secrets, users and tenants.

## Boundaries

- Owns the console screens, the desktop shell, and their unit, mock-API and live-server tests.
- Never enforces authorization: the console hides or disables controls, and the server decides.
- Never implements a server route or an SDK client: those belong to go-xkms.
- Never takes go-xkms from a git checkout, a local path or a vendored copy: only from published artifacts.
- Never keeps build output in the repository.

## Features

The code and tests of an `in progress` console screen are in the repository, except for a part that its row marks as open. The build leaves `web/app` out, so CI does not build, test or release any screen until `standalone-build` is done. CI does not build or test the desktop shell either.

| Feature | Status | Requirements | Detail |
|---|---|---|---|
| standalone-build | in progress | The repository builds, lints, type-checks, tests and releases on its own in the web toolchain image. No unit is skipped. The live-server tests run against a published xkmsd binary. (#11) | [docs/standalone-build](./standalone-build/), [docs/live-e2e](./live-e2e/) |
| sign-in | in progress | An operator signs in with a passkey or an enrolled certificate, and registers a passkey account. The screen offers the methods that the server reports, and offers a passkey only where the browser supports it. The message for a rejected passkey sign-in does not reveal whether the account exists. | [docs/web-console](./web-console/) |
| console-shell | in progress | Navigation, search and the overview follow the server's capabilities and, for most entries, the permissions of the role. The top bar selects a tenant and shows its barrier state; the selection does not limit what the screens show. Settings show the session, its roles and the theme. | [docs/web-console](./web-console/) |
| keys | in progress | An operator lists, generates, imports, rotates, exports and deletes keys. The key page offers the operations that fit the key, its state and the role, and says why another is disabled. The server decides on key transfer and attestation, which the page does not check against the role. FROST key packages and image signing keys have their own screens. | [docs/web-console](./web-console/) |
| certificates | in progress | An operator lists certificates, reads one with its chain, and exports or deletes it. The certificate authority screen issues a certificate, signs a request, revokes, checks revocation, and downloads the CA bundle and the CRL. | [docs/web-console](./web-console/) |
| tpm-policies | in progress | An operator creates, verifies, revokes and deletes TPM policies, and generates a key bound to one. The screen edits a policy's description and automatic unseal setting; new PCR values are approved with `xkmsctl`. The screen lists the objects bound to a policy and rotates the policy authority. | [docs/web-console](./web-console/) |
| secrets-views | in progress | The passwords, platform secrets, OIDC credentials and SSH screens list, add and delete entries as the role allows. The password vault unlocks with a passphrase, a passkey or an xKey factor, and has a recovery code. Each list on these screens has an empty state. Open: text with sufficient contrast on every screen. (#5) | [docs/web-console](./web-console/) |
| system-screens | in progress | The backends screen shows each backend and its capabilities. The PIN screen changes the security officer and user PINs and clears a lockout. The PIV screen lists the slots of a smart card. | [docs/web-console](./web-console/) |
| web-console-access | in progress | User detail is linkable, with the tabs Profile, Roles, Passkeys and Certificate bindings. Tenant detail is linkable, with the tabs Overview, Quotas, Entitlements and TPM. User and tenant detail use existing SDK calls only. Open: invitations are listed with recipient and state, and created and revoked as the role allows; this needs an invitation client in the go-xkms SDK. Open: every control the role cannot use is hidden, or disabled with the reason. (#12) | [docs/web-console](./web-console/) |
| desktop-shell | in progress | The desktop application embeds the web console. It connects to a remote server, or runs the engine in the same process on a loopback address with a token made at each launch. It saves connections in a file that it creates readable only by its owner. Open: its go-xkms dependency is current. Open: the console's API calls go to the server that the shell names; from the code, the address can arrive after the API client is created, which no run has confirmed. (#3, #13) | [docs/desktop-shell](./desktop-shell/) |
| console-package | planned | The release job builds and tests the console once and publishes the bundle as a versioned OCI artifact on ghcr.io. The artifact is signed with cosign and carries a checksum and provenance. go-xkms pins its version and digest and embeds it. (#10) | none |
| invite-redemption | planned | A person who was invited redeems the invitation in the console. The console reads the server's capability flags and offers invitations only where the server supports them. (#6) | none |
| docs-match-main | in progress | The SPEC statuses, every docs/<feature>/ folder, the README and the operator guides describe what main does today. Open: the README has sections for features, installation, quick start and configuration. Open: the corrections from the latest check of each page against the code. (#14) | [docs](./) |

## Interfaces

- SDK: none. The console consumes `@go-xkms/sdk` and `@go-xkms/svelte-auth`.
- CLI: none. The desktop application is configured by `XKMS_DESKTOP_MODE`, `XKMS_SERVER_URL` and `XKMS_CONFIG`.
- API: none on the network. The desktop shell binds connection and bookmark calls for the embedded console ([gui_enabled.go](../web/desktop/gui_enabled.go)).
- Release files: one console archive with its SHA-256 file per version tag, once `web/app` is no longer skipped ([release.yml](../.github/workflows/release.yml)).

## Release criteria

No release-candidate milestone is open. A first release candidate needs all of these:

- `web/app` is built, linted, type-checked and tested in CI, and no unit is skipped.
- Every first-party package is pinned to a published go-xkms release.
- The live-server tests pass against a published xkmsd binary.
- The release job publishes the console archive and its checksum.
