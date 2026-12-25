# xkms-console specification

> **Status: NORMATIVE** · Scope: xkms-console, the web console and the desktop console of go-xkms · Last verified: 2026-12-24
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
| standalone-build | in progress | The web units build, lint, type-check, test and release from this repository alone, in the web toolchain image. Open: `web/app` is part of all of these; it is skipped today. Open: the live-server tests run the console built here against a pinned, published xkmsd binary; they do not run today. (#11) | [docs/standalone-build](./standalone-build/), [docs/live-e2e](./live-e2e/) |
| sign-in | in progress | An operator signs in with a passkey or an enrolled certificate, and registers a passkey account. The screen offers each method unless the server reports it as off, and offers a passkey only where the browser supports it. The message for a rejected passkey sign-in does not reveal whether the account exists. | [docs/web-console](./web-console/) |
| console-shell | in progress | Navigation and search follow the server's capabilities and the permissions of the role; Certificate Authority, TPM Policies and Platform Secrets follow the capability only. The overview follows the permissions of the role. The top bar selects a tenant and shows its barrier state; the selection does not limit what the screens show. Settings show the session, its roles, the server's capabilities and the theme. | [docs/web-console](./web-console/) |
| keys | in progress | An operator lists, generates, imports, rotates, exports and deletes keys. The key page offers the operations that fit the key, its state and the role, and says why another is disabled. The server decides on key transfer and attestation, which the page does not check against the role; the page offers the export of raw key material only with the `keys:export` permission. FROST key packages and image signing keys have their own screens. Open: FROST key generation sends the algorithm names that the server accepts, and Generate offers no mode whose key cannot sign (#19). Open: the key list reaches every key of each backend. Open: choosing a key opens it on the chosen backend, also when another backend has the same key ID. | [docs/web-console](./web-console/) |
| certificates | in progress | An operator lists certificates, reads one with its chain, and exports or deletes it. The certificate authority screen issues a certificate whose key stays with the CA, signs a request, revokes by serial number, checks whether a revocation is recorded, downloads the CA bundle, and generates and downloads a new CRL. Open: the issue form no longer says that the CA returns the private key. | [docs/web-console](./web-console/) |
| tpm-policies | in progress | An operator creates, verifies, revokes and deletes TPM policies, and generates a key bound to one. The screen edits a policy's description and automatic unseal setting, and approves again a policy without PCR values; new PCR values are approved with `xkmsctl`. The screen lists the objects bound to a policy and rotates the policy authority. Open: the rotation dialog says that approved policies are signed again and their keys keep working. | [docs/web-console](./web-console/) |
| secrets-views | in progress | The passwords, platform secrets and OIDC credentials screens list, add and delete entries, and the SSH screen lists, generates and deletes keys, as the role allows. The password vault unlocks with a passphrase, a passkey or an xKey factor, and has a recovery code. A stored password or platform secret is hidden until the operator shows it. Deleting an entry or key asks for its name. Each list on these screens has an empty state. Open: text with sufficient contrast on every screen. (#5) | [docs/web-console](./web-console/) |
| system-screens | in progress | The backends screen lists each backend, and shows its capabilities on request to a role with `backends:read`. The PIN screen changes the security officer and user PINs and clears a lockout. The PIV screen lists the slots of the chosen backend, read only. | [docs/web-console](./web-console/) |
| web-console-access | in progress | User detail is linkable, with the tabs Profile, Roles, Passkeys and Certificate bindings. Tenant detail is linkable, with the tabs Overview, Quotas, Entitlements and TPM. User and tenant detail use existing SDK calls only. An operator lists, enables, disables and deletes users, binds a certificate to a user, and sets a tenant's quotas, entitlements and TPM mode, as the role allows. Open: creating a user works; the server requires an email address and the form has no field for it. Open: creating a tenant works; from go-xkms v0.68.0-alpha the server requires a first administrator and the form has no field for it. Open: deleting a user asks for confirmation first. Open: invitations are listed with recipient and state, and created and revoked as the role allows; this needs an invitation client in the go-xkms SDK. Open: every control the role cannot use is hidden, or disabled with the reason. (#12) | [docs/web-console](./web-console/) |
| desktop-shell | in progress | The desktop application embeds the web console. It connects to a remote server, or runs the engine in the same process on a loopback address with a token made at each launch. It can save connections in a file that it creates readable only by its owner; no screen saves or lists them yet. The engine stops when the window closes. A launch without a usable connection ends with an error. Open: its go-xkms dependency is current. Open: the console's API calls go to the server that the shell names; from the code, the API client is created before the address is read, so calls go to the page address, and go-xkms cannot allow the window's origin on Linux and macOS for cross-origin calls. No run has confirmed this. (#3, #13) | [docs/desktop-shell](./desktop-shell/) |
| console-package | planned | The release job builds and tests the console once and publishes the bundle as a versioned OCI artifact on ghcr.io. The artifact is signed with cosign and carries a checksum and provenance. The version, digest and verification rules are documented, so that go-xkms can pin, verify and embed it. (#10) | none |
| invite-redemption | planned | A person who was invited redeems the invitation in the console. The console reads the server's capability flags and offers invitations only where the server supports them. (#6) | none |
| docs-match-main | in progress | The SPEC statuses, every docs/<feature>/ folder, the README and the operator guides describe what main does today. The README has sections for features, installation, quick start and configuration. Open: the README describes the SPEC as it is; it still says that the SPEC lists only the standalone build. (#14) | [docs](./) |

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
