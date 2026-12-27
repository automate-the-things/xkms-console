# Web console: architecture

> **Status: NORMATIVE** · Scope: `web/app`, the browser application, and the go-xkms API it consumes · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

This folder covers every console screen in [SPEC.md](../SPEC.md): `sign-in`, `console-shell`, `keys`, `certificates`, `tpm-policies`, `secrets-views`, `system-screens` and `web-console-access`.

## Problem

Operators need to manage a key service from a browser, and see only what their role allows. The same screens must work in two hosts: under `/ui/` on xkmsd, and at the root of the desktop window.

## Shape

A Svelte 5 single-page application with no server part of its own. It is a client of the xkmsd REST API.

| Choice | Reason |
|---|---|
| Routes are in the URL hash | The server needs no route per screen, and the same links work in both hosts |
| Relative asset paths (`base: "./"`) | An absolute `/ui/` path breaks the desktop window, which serves from the root |
| One API client for the whole application | One place attaches the token. The client exists before sign-in, so it asks for the token on each request |
| Permissions come from the server | The console reads the session's permission map and never works out a role itself |

## Rejected alternatives

| Alternative | Reason |
|---|---|
| An absolute asset base of `/ui/` | The desktop window serves the assets from the root, so the paths would break there |
| A fixed bearer token given to the API client when it is created | The sign-in screens use the client before a token exists |
| Key agreement (ECDH) in the browser's WebCrypto | The private key must not leave the backend |

## Components

| Directory in `web/app/src` | Holds |
|---|---|
| `main.ts`, `App.svelte` | Start-up, the signed-in gate, the route-to-view table |
| `stores/` | Router, session, API client, tenant, theme, toasts |
| `lib/` | Logic without a screen: navigation rules, tabs, sign-in options, search, vault, formats |
| `components/` | The shell, dialogs, tables, gated controls; `components/keys/` has the key operation panels |
| `views/` | One file per screen, except key detail, which is `components/KeyDetail.svelte` |

go-xkms owns the API, the SDK client, token storage and renewal, and the passkey and certificate ceremonies.

## Data flow

1. `main.ts` sets up authentication, starts the [desktop bridge](../desktop-shell/architecture.md) and mounts `App` without waiting for the bridge to answer.
2. Signed out, `App` shows only the sign-in and registration screens, whatever the route.
3. After sign-in, `App` reads the session with `auth.me()`: name, roles, permissions, capabilities and tenant. When that read fails, `App` repeats it at once, with no pause and no limit, until it succeeds or the sign-in ends.
4. The shell builds the menu from the permissions and capabilities, and the route picks the view.
5. A view calls the SDK. The client adds `Authorization: Bearer <token>`. The auth package supplies and renews the token; in the desktop's standalone mode the client sends the engine's own token as it is.

In a browser the API is at the page's own origin. In the desktop window it should be the engine that the shell names, but the client is created before that address arrives. See [Known gaps](../desktop-shell/architecture.md#known-gaps). In development, Vite forwards `/api`, `/xkms`, `/health` and `/v1` to a local xkmsd.

## Consumed SDK packages

`web/app/package.json` pins both packages to files of the go-xkms release v0.67.0-alpha, which has neither. `@go-xkms/sdk` is in the releases from v0.69.0-alpha on; `@go-xkms/svelte-auth` is in none. Until one release has both and `web/app` pins it, no make target and no CI job installs, type-checks, tests or builds `web/app`. See [Skips](../standalone-build/engineering.md#skips).

`@go-xkms/svelte-auth`:

| Import | Used for |
|---|---|
| `initAuth` | Configuring token storage and renewal, with the prefix `xkms` and the API prefixes `/api/` and `/xkms/` |
| `authStore`, `setAuthenticated`, `endSession` | The signed-in state |
| `getValidAccessToken`, `readRefreshToken` | The bearer token, and sign-out |
| `BrowserCredentialProvider` | Passkey and certificate ceremonies |
| `isNetworkFailure`, `isUserDeclined` | Sorting sign-in failures |
| `AuthContext`, `AuthTokens`, `AuthMethod`, `AuthClientHost`, `CredentialProvider` | Types |

`@go-xkms/sdk`: `XkmsClient`, `XkmsApiError`, `isWailsRuntime`, `pcrBranch`, the vault helpers `enrollVaultPasskey`, `unlockVaultPasskey`, `keyFactorFingerprints` and `unlockWithXkey`, and the request and response types.

## Consumed API surface

The console names SDK methods, not request paths. These are all the methods it calls on `XkmsClient`:

| Client group | Methods |
|---|---|
| `auth` | `me`, `logout`, `webAuthnBeginLogin`, `webAuthnFinishLogin`, `webAuthnRegisterBegin`, `webAuthnRegisterFinish` |
| `capabilities` | `get` |
| `health` | `health`, `ready` |
| `backends` | `list`, `get` |
| `keys` | `list`, `versions.list`, `generate`, `importParams`, `import`, `rotate`, `delete`, `sign`, `verify`, `encrypt`, `encryptAsym`, `decrypt`, `wrap`, `wrapById`, `unwrapById`, `deriveECDH`, `export`, `exportMaterial`, `copy`, `attest` |
| `certs` | `list`, `get`, `getChain`, `tlsBundle`, `delete` |
| `ca` | `certificate`, `bundle`, `issue`, `signCSR`, `revoke`, `isRevoked`, `generateCRL` |
| `frost` | `listKeys`, `generateKey`, `importKey`, `deleteKey`, `verify`. Not called: `getKey`, `generateNonces`, `signRound`, `aggregate` |
| `signingKeys` | `list`, `set`, `resolve`, `delete` |
| `tpmPolicies` | `list`, `get`, `create`, `update`, `setDescription`, `setAutoUnseal`, `verify`, `objects`, `rotateAuthority`, `revoke`, `delete` |
| `passwords` | `status`, `unlock`, `lock`, `list`, `get`, `add`, `delete`, `vaultStatus`, `vaultEnroll`, `vaultRotate`, `vaultRemoveFactor`, `vaultRecover` |
| `platform` | `status`, `putSecret`, `getSecret`, `resealSecret`, `deleteSecret` |
| `oidcCredentials` | `list`, `create`, `importTokens`, `startDeviceLogin`, `waitForDeviceLogin`, `refresh`, `getAccessToken`, `delete` |
| `ssh` | `listKeys`, `generateKey`, `deleteKey` |
| `users` | `list`, `get`, `create`, `enable`, `disable`, `delete`, `credentials`, `bindCert` |
| `tenants` | `list`, `get`, `create`, `updateQuotas`, `updateEntitlements`, `getTPMMode`, `setTPMMode` |
| `pin` | `changeSO`, `changeUser`, `lockoutStatus`, `resetLockout` |
| `piv` | `listSlots` |

A screen that needs another call needs it in the go-xkms SDK first.

## Persistence

| Where | What |
|---|---|
| `localStorage`, `xkms_theme` | The theme |
| `sessionStorage`, `xkms.tenant` | The selected tenant |
| `localStorage`, `xkms_token` and `xkms_refresh_token` | The access and refresh tokens. `@go-xkms/svelte-auth` writes and removes them |

The session (name, roles, permissions and capabilities) is in memory only. So are the passwords, platform secrets, recovery codes and key operation results that the page shows.

## Trust boundaries

- **The server decides.** Hidden items and disabled controls help the operator; they protect nothing. A typed route still opens its view, and the server refuses its calls.
- **Missing permission data fails closed.** Without a session every permission check is false.
- **Sign-in reveals no account.** When the server refuses a passkey sign-in, the message does not say whether the account exists. An unreachable server and a browser without passkeys have their own messages.
- **Vault unlock.** The xKey browser extension releases the PIV, certificate and TPM factors. Their secrets do not reach the page. A passphrase and a passkey credential do pass through the page, which sends them to the server.
- **Tenancy.** The server takes the tenant from the identity. The tenant switcher changes only the seal mark; it does not change which tenant's data the screens show.
- **Secrets on screen.** Each vault password and platform secret stays hidden until the operator selects **Show** on that entry; several can be visible at once. Locking the vault drops every password shown, and discards one that is still on its way. A platform secret is masked while it is typed, unless the operator selects **Show value**. **Copy token** puts an OIDC access token on the clipboard; the page does not show or keep that token. A decrypted text, a derived key, exported raw key material and a vault recovery code have no such step: the page shows them as soon as the server returns them.
- **Page origin.** When xkmsd serves the console, it sends a Content Security Policy that allows only its own origin and refuses framing. It also turns off content-type sniffing and referrers. Cross-origin access to the API is off unless the server's configuration turns it on. The fonts are part of the bundle.
- **Stored data is text.** Names, labels and other server data are drawn through Svelte, which escapes them. No view inserts raw HTML.
- **Left to the server.** The console does not implement TLS, session lifetime, tenant isolation, rate limits or an audit record. Its input checks help the operator; they do not protect the server.

## Not in scope

- Enforcing authorization.
- Offline use. The console keeps no copy of server data.
- Invitations: no screen exists.
