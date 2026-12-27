# Web console: engineering

> **Status: NORMATIVE** · Scope: `web/app` routing, session, gating, views and tests · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

Design and consumed API: [architecture.md](architecture.md). Paths below are under `web/app/`.

## Scripts

| Script | Runs |
|---|---|
| `npm run dev` | The Vite development server, on port 5174 or the next free port |
| `npm run lint` | The self-containment check |
| `npm run typecheck` | `svelte-check`; a warning fails |
| `npm run test` | Vitest with coverage |
| `npm run build` | The bundle, in `dist/` |
| `npm run e2e` | Playwright against the mocked API |
| `npm run preview` | The built bundle |

**`web/app` is not built or tested today.** `make deps`, `lint`, `typecheck`, `test`, `build` and `e2e` skip it, and so do the CI jobs, which run those targets. They succeed without it, so a green CI run says nothing about its types, tests or bundle. `npm ci` cannot install it yet either: from a clean checkout, only `npm run lint` runs. See [Skips](../standalone-build/engineering.md#skips) for the reason and what ends it.

`XKMS_DEV_API` sets the xkmsd that the development server forwards to. The default is `https://localhost:8443`, and its certificate is not checked.

## Routing

`src/stores/router.svelte.ts` exports `parseHash`, `routerStore` and `navigateTo`. `staticRoutes` is the table of fixed routes. An unknown route shows the title "Not found" above a text that says the screen is planned and available in `xkmsctl`, which is not correct. So does an unknown tab in a key or certificate address; an unknown tab of a user or tenant opens the first tab. Signed in, `/login` and `/register` lead to the dashboard.

| Area | Routes |
|---|---|
| Signed out | `/login`, `/register` |
| Overview | `/`, `/dashboard` |
| Keys | `/keys`, `/keys/<id>[/<tab>[/<operation>]]`, `/frost`, `/signing-keys` |
| Certificates | `/certs` (also `/certificates`), `/certs/<id>[/overview\|chain\|export][?backend=<id>]`, `/ca` |
| Devices | `/tpm/policies` |
| Secrets | `/passwords`, `/platform`, `/oidc/credentials` |
| SSH | `/ssh` |
| Access | `/users`, `/users/<id>[/<tab>]`, `/tenants`, `/tenants/<id>[/<tab>]` |
| System | `/backends`, `/pin`, `/piv`, `/settings` |

- `parseKeyDetailPath` in `src/lib/keyDetailTabs.ts` reads key routes. The older forms `/keys/<id>/<operation>`, `/keys/<id>/rotate` and `/keys/<id>/delete` redirect.
- `parseDetailPath` in `src/lib/access.ts` reads user and tenant routes, and `detailPath` writes them.

## Invariants

- **One client.** `getSDKClient()` in `src/stores/sdkClient.ts` holds the only `XkmsClient`. No view builds a request path or calls `fetch`. The client fixes its base URL when it is created.
- **The token is read for each request.** The client asks for it for every request that carries one; health, sign-in, registration and renewal calls carry none. A loopback token from the desktop shell is sent as it is; any other token comes from `getValidAccessToken()`.
- **The console writes no token to browser storage itself.** `@go-xkms/svelte-auth` does; see [Persistence](architecture.md#persistence). In desktop standalone mode the console also keeps the loopback token on `window`.
- **The session is in memory only.** `sessionStore` holds the answer of `auth.me()`. `App.svelte` loads it when the state is signed in and no session is loaded. `loadSession()` never throws: a failure leaves no session, so every `can()` is false. `App.svelte` calls it again as soon as it fails, with no pause and no limit, until it succeeds or the sign-in ends.
- **Signed out, only two screens exist.** `App.svelte` shows them unless `authStore.status` is `authenticated`.
- **Gates read the server's answer.** They use the session's permissions, capabilities and tenant, and for a key also its type and state; never a role name. They decide what is shown, not what is allowed.
- **Set-up is safe to repeat.** `setupAuth()` configures the auth package once.

In its v0.67.0-alpha source, the auth package keeps these rules:

| Event | Result |
|---|---|
| A request with a token that has expired or expires within 60 seconds, when a refresh token is stored | The token is renewed first. Requests at the same time share one renewal. A token whose expiry cannot be read is sent as it is |
| A 401 from a path under `/api/` or `/xkms/`, when a refresh token is stored | One renewal and one repeat of the request. This does not reach the console's calls: its client keeps the `fetch` from before the package replaced it, so the console shows the 401 as an error |
| The server answers the renewal with any error status, 5xx included, or without a token | The session ends and the tokens are removed |
| The network fails during the renewal | The session stays |
| Sign-in, renewal or sign-out in another tab | This tab becomes signed in or signed out. The loaded session is not cleared or read again |

The console does not call `validateSession`, so a stored token is not checked at start. After a page reload in a browser the sign-in screen shows first, although the tokens are still stored. That screen reads the server's capabilities, and this request takes the stored token. A valid token changes nothing, and the operator signs in again. An expired or nearly expired token is renewed when a refresh token is stored: success brings the session back without any action, an error status removes the tokens, and a network failure keeps them.

## Session and permissions

`src/stores/session.svelte.ts`:

| Function | Contract |
|---|---|
| `loadSession()` | Reads `auth.me()` into `sessionStore` |
| `can(resource, action)` | True only when `permissions["<resource>:<action>"]` is `true`. False without a session. The console expects a server with role checks turned off to return every permission as `true` |
| `hasCapability(name)` | Whether the server offers a feature |
| `sessionTenant()` | The identity's tenant, or undefined |
| `clearSession()` | Forgets the session, at sign-out |

The ways to gate:

| Gate | Use | Effect |
|---|---|---|
| `itemVisible` in `src/lib/nav.ts` | Menu items | Hidden unless both the permission and the capability pass |
| `GatedButton` | Actions on Passwords, Platform secrets, OIDC credentials and SSH | Disabled, with the reason in its title and for screen readers. TPM policies, Certificate authority, PIN, Backends (**Show details**) and Dashboard (**Generate a key**) do the same with their own code. Certificate detail replaces Delete with the reason as text |
| `can()` around the control | Actions on Keys, Key detail, FROST, Image signing keys and Users | The control is left out. On Key detail, a sentence takes the place of **Rotate** |
| `src/lib/access.ts` | User and tenant detail | The tab or action is disabled, with a reason |
| `src/lib/keyDetailTabs.ts` | Key detail | A tab is hidden. An operation is disabled, with a reason |

Confirmation differs by action:

| Confirmation | Actions |
|---|---|
| `TypedConfirm`, which asks for the exact name | Delete a password entry, platform secret, OIDC credential or SSH key; unbind an image signing key |
| The view's own typed check | Delete a certificate or a TPM policy; revoke a certificate |
| A dialog with **Cancel** and **Rotate**, nothing to type | Rotate the TPM policy authority. The dialog says that approvals are lost; the server signs approved policies again |
| None: the action runs at once | Rotate or delete a key, or export its raw material; discard FROST dealer packages; delete a FROST key or a user; disable a user; remove a vault factor; revoke or re-approve a TPM policy or change its auto-unseal; reseal a platform secret; change a tenant's TPM mode, quotas or entitlements |

`App.svelte` has no permission check per route. A view opened by its address shows the server's 403 as an error.

## Views by area

"Shown with" is what the menu item needs: a permission as `resource:action`, or a server capability.

| View | Shown with | Actions and their permissions |
|---|---|---|
| Dashboard | always | Shows health, version, and clustered or standalone. The backend count needs `backends:list`; the key and certificate counts need that and `keys:list` or `certs:list`. With no keys, it shows a **Generate a key** link, disabled without `keys:create` |
| Keys | `keys:list` | Generate needs `keys:create` and `backends:list`, import needs `keys:import` |
| Key detail | `keys:list` | See [Key detail](#key-detail) |
| FROST | `keys:list`, capability `frost` | Generate needs `keys:create`, Import `keys:import`, Verify `keys:verify`, Delete `keys:delete`. The capability means that the server is built with FROST, not that a FROST backend is configured. Generate sends `ed25519`, `secp256k1` or `p256`, which the server refuses; it accepts full names such as `FROST-Ed25519-SHA512`. The unit tests mock the client, so they do not show this |
| Image signing keys | `attestation_signing_keys:list` | `attestation_signing_keys:bind`, `get`. The bind dialog lists keys without a backend, which the server refuses, so it always asks for a typed key ID |
| Certificates, certificate detail | `certs:list` | Delete needs `certs:revoke` |
| Certificate authority | capability `ca` | `certs:read`, `issue`, `revoke` |
| TPM policies | capability `tpm_policies` | `tpm_policy:get`, `create`, `update`, `verify`, `rotate`, `revoke`, `delete`; binding a key needs `keys:create` and always uses the backend ID `tpm2` |
| Passwords | `passwords:read`, capability `passwords` | `passwords:write`, `delete` |
| Platform secrets | capability `platform` | Store `keys:create`, reveal `keys:get`, reseal `keys:update`, delete `keys:delete` |
| OIDC credentials | `oidc_credentials:list`, capability `oidc_credentials` | `oidc_credentials:create`, `update`, `token`, `delete` |
| SSH | `ssh:read`, capability `ssh` | `ssh:write`, `delete` |
| Users, user detail | `users:list` | `users:create`, `read`, `enable`, `disable`, `delete`. Binding a certificate needs `users:update`. Every create fails today: the server requires an email address, which the page and the SDK's request type do not have |
| Tenants, tenant detail | `tenants:list`, capability `tenants` | `tenants:set_quotas`, `set_entitlements`, `set_tpm_mode`. **+ Create** has no gate; the server refuses it when the role does not allow it. The server also requires a name, but **Create** needs only the tenant ID. From go-xkms v0.68.0-alpha on, every create fails: the server also requires a first administrator, which the page does not send |
| Backends | `backends:list` | Details need `backends:read` |
| PIN | `pin:read` | `pin:write` |
| PIV | `piv:read` | None. Without `backends:list` the operator types the backend name. Every slot list fails with 503: xkmsd does not start its PIV manager in go-xkms v0.67.0-alpha and v0.70.98-alpha. The page opens with the first backend of the list, of whatever type |
| Settings | always | None |

### Key detail

| Tab | Needs |
|---|---|
| Overview | nothing more |
| Versions, Activity | `keys:list` |
| Policy | nothing more; **Rotate** needs `keys:rotate` |
| Operations | nothing more; see below |
| Public key | `keys:get`; hidden for a symmetric key |
| Lifecycle | `keys:delete` |

| Operation | Permission | Key types |
|---|---|---|
| Sign, Verify | `keys:sign`, `keys:verify` | `rsa`, `ecdsa`, `ed25519` |
| Encrypt | `keys:encrypt` | `symmetric`, `rsa` |
| Decrypt | `keys:decrypt` | `symmetric` |
| Wrap | `keys:wrap` | all |
| Derive | `keys:derive` | `ecdsa` |
| Transfer | not checked by the console | all |
| Attestation | not checked by the console; raw key material export on this panel needs `keys:export` | all |

The state of the current version also counts. A disabled version can still verify and nothing else. A retired version runs nothing. While the state is not known, because the versions are loading or cannot be read, it disables no operation and the server decides.

### Tenant detail

Overview, Quotas and Entitlements need the capability `tenants`, and `tenants:read` for the identity's own tenant or `tenants:read:cross` for another. The TPM tab needs `tenants:read`, the capability `tpm_policies`, and an identity of the system tenant; so does changing the mode, with `tenants:set_tpm_mode`. An identity with no tenant counts as the system tenant.

The console cannot read a tenant's current quotas or entitlements. Both forms start empty and every value must be entered, because **Save** replaces them all.

### Lists across backends

The server lists keys and certificates per backend, so both lists also need `backends:list`.

- Certificates: `src/lib/certList.ts` reads every page of each backend. One failing backend is left out without a message; when all fail, the view shows the error.
- Keys: `KeysView.svelte` makes one list call per backend and does not follow pages. One failing backend fails the whole list. A row or a link opens the first loaded key with that ID, whatever its backend, so a key with the same ID on a second backend, or one past the first page, cannot be opened.

### Search

`src/lib/search.ts` finds pages, keys, certificates, TPM policies and users. It reads only the lists that the session may open. Keys and certificates also need `backends:list`, and only the first page of each backend is searched. It shows at most 50 results. The results follow the typed text after 150 ms, and Enter opens the selected one of the results on screen, so a fast Enter can open an earlier match. A result opens the page that lists the item, not the item itself.

## Sign-in

`loadSignInOptions` in `src/lib/signin.ts` offers a method when the credential provider and the server both have it. The server's flags are `webauthn_enabled` and `piv_login_enabled`. A flag that cannot be read counts as on, so a failed check does not lock the operator out. When the browser has no WebAuthn, the passkey button is not offered.

## Errors

- A view shows a failed read in place. Many views add **Try again**; Keys, key detail, Certificates, certificate detail, FROST, Image signing keys, Users, user detail, Tenants and tenant detail do not. Dashboard has **Check again** for the health status; for a failed count it says to reload the page.
- A failed action shows in its dialog, in place, or as a toast. Rotating or deleting a key, deleting a FROST key, resealing a platform secret, and enabling, disabling or deleting a user use a toast, for example.
- An unhandled rejection becomes a toast. A toast closes after 5 seconds.
- A failed tenant read leaves the seal mark at "unknown" and does not end the session.
- Sign-out always clears the local session, even when the server call fails.
- A failed `auth.me()` shows its error only on Settings, as "Could not load your session", with **Reload session**. Because the load repeats at once, the error alternates with "Loading session…". Dashboard stays on "Loading your permissions…", and the gated menu items are missing.
- The console's code writes no logs; the browser still reports unhandled errors in its own console. It sends no metrics or audit records of its own.

Named errors. Unless the table says otherwise, the user sees the error's own message.

| Error | From | When | What the user sees |
|---|---|---|---|
| `XkmsApiError` | SDK | The server answered with an error status | The server's message, else its error code, the status text, or "request failed with status N". Sign-in and registration show their own texts instead. Special cases are below |
| `XkmsNetworkError` | SDK | No HTTP answer came | Its message. The sign-in and registration screens say "Can't reach the server" |
| `VaultPasskeyPrfUnsupportedError` | SDK | The browser or security key lacks what a vault passkey needs, at creation or unlock | Its message, which suggests another security key, a current browser or the passphrase. No other factor is tried |
| `VaultPasskeyUnavailableError` | SDK | A vault passkey cannot be used | Its message |
| `XkeyExtensionUnavailableError` | SDK | **Unlock with xKey** without the extension | Its message, which says what to install |
| `XkeyBridgeError` | SDK | xKey refuses or does not answer | Its message |
| `OIDCDeviceLoginError` | SDK | A device login expired, or none is in progress | Its message, in the login dialog |
| `CodexAuthParseError` | `src/lib/oidcCredential.ts` | The pasted `auth.json` cannot be used | What is wrong with it, without the pasted text |

Status codes with their own handling:

| Where | Status | What the user sees |
|---|---|---|
| Dashboard, readiness call | 503 | Unhealthy |
| Certificate authority | 503 that says the CA is not set up | "No CA certificate yet" |
| Passkey sign-in | any error status | "Sign-in failed. Check your details and try again." |
| Certificate sign-in | 401, 403 | "Your certificate isn't recognised." |
| Certificate sign-in | 400 | "Your browser did not send a certificate." |
| Certificate sign-in | any other error status | "Certificate sign-in failed. Try again, and if it happens again ask your administrator." |
| Registration, first call | 403 | "This server doesn't accept a new account for this email address." |
| Registration, first call | 400, 409 | "The server couldn't accept these details." |
| Registration | any other error status | "Account creation failed. Try again, and if it happens again ask your administrator." |
| PIV, backend list | 403 | A field to type the backend name |

Some failures show no error:

| What fails | What the user sees |
|---|---|
| A list in Search | No results from that list. For keys and certificates, none from the failing backend, or none at all if the backend list fails |
| The chain of a certificate | "No chain is stored for this certificate." |
| The key count of a TPM policy | "?" |
| The server version on Dashboard | No version |
| The certificates of the key's backend, on the Overview tab of a key | No link to the certificate |
| One backend's certificates, when a certificate address names no backend | That backend is passed over. If no other backend has the certificate: "no backend holds it" |
| TPM policies in the **Generate** dialog of Keys | Only the policy "platform" |
| The theme, when the browser blocks `localStorage` | An empty page. `src/stores/theme.svelte.ts` reads the storage when it is loaded and does not catch the error, so by the code the console does not start |
| Decrypted bytes that are not UTF-8 | Text with replacement characters. **Copy** copies that text, until the operator chooses **Show base64** |

## Tests

No make target and no CI job runs the first two tiers while `web/app` is skipped. The CI job for the live tier succeeds without running a test, because `CORE_SERVER_VERSION` is `none`. A pinned server alone does not make that tier run; [live-e2e](../live-e2e/engineering.md#state) names what else is missing.

| Tier | Where | Needs |
|---|---|---|
| Unit | `test/*.test.ts`, Vitest with jsdom | Installed packages. The bundle and lock file tests have conditions, listed under [Skips](../standalone-build/engineering.md#skips) |
| Mocked API | `e2e/*.spec.ts`, Playwright with Chromium | Installed packages and the browser. It starts a Vite server on port 5180, or uses one that already runs there |
| Live server | [live-e2e](../live-e2e/engineering.md) | A running xkmsd |

Coverage floors are 90 percent for statements, lines and functions, and 80 percent for branches. Branches are lower because the Svelte compiler adds branches that no source line has. `src/main.ts` and type files are not counted.

### Coverage today

The table names what no test in the first two tiers covers.

| Area | Checked in | Not checked |
|---|---|---|
| Session | `session.test.ts`, `store_session_extra.test.ts`, `app_routing.test.ts` | The repeated load after a failure |
| Tenant switcher | `tenant_switcher_seal.test.ts` | That the chosen tenant does not limit the lists |
| Keys | `view1_keys.test.ts`, `comp_keydetail.test.ts`, `key_detail_tabs.test.ts` | The same key ID on two backends; keys past the first page |
| FROST | `view3_frost.test.ts`, `view3_frost_import.test.ts` | Generation without dealer mode; a threshold of 1; a participant list whose length differs from the total; importing what **Copy** gives |
| Contrast | `theme_contrast.test.ts`, `theme_tokens.test.ts`, `state_text_classes.test.ts`, `secrets_contrast.test.ts`: the colour pairs that `app.css` sets, from the tokens; `e2e/contrast.spec.ts`: rendered screens. See [Contrast checks](#contrast-checks) | Text over an image or gradient; dialogs that a screen opens; focus rings, which are not text |

These tests pass with a request that the server refuses, because the mock accepts it. [Views by area](#views-by-area) gives the server's rule.

| Test file | Test | Request |
|---|---|---|
| `test/view3_frost.test.ts` | "sends the threshold, total, and dealer flag the server expects", "omits an empty key id and empty participants rather than sending blanks", "masks every secret share until the operator reveals it", "discards the packages on request so shares do not linger" | `algorithm: "ed25519"` |
| `test/view_signing_keys.test.ts` | "binds a repository to an asymmetric key from the key list", "keeps a bind failure inside the dialog" | A key list without a backend |
| `test/view2_users.test.ts` | "creates a user with the form fields and defaults" | No email address |
| `e2e/mutations.spec.ts` | "Users: create sends the username/role/tenant shape and toasts success" | No email address |
| `test/view2_tenants.test.ts` | "creates a tenant with the shared isolation default", "creates a tenant with a dedicated isolation type when selected" | No first administrator; refused from go-xkms v0.68.0-alpha on. The second test also sends an empty name, which v0.67.0-alpha and v0.70.12-alpha refuse |

### Mocked API tier

- `installDefaultApiMocks` in `e2e/support/mockApi.ts` answers every call under `/api/v1`, `/xkms/v1` and `/health`. A read with no mock gets `{}`; a write with no mock gets 404. The defaults ignore the query string, so a key list without `backend` succeeds here and fails on the server. An override ignores it too, unless its path names a query; then the path and the query must both match. Install `mockOnce` and `mockError` overrides after the defaults. The default for `GET /api/v1/platform/status` has no `names`, which the Platform Secrets page reads: a test that opens that page must override it.
- `seedAuthenticated` in `e2e/support/mockAuth.ts` signs in through a fake desktop bridge and the real `bootstrapDesktop`.
- `sign-in.spec.ts` compares `ALL_PERMISSIONS` (defined in `e2e/support/mockAuth.ts`) with the permissions in the source. Add a new permission to `ALL_PERMISSIONS`. It finds only literal `can("x", "y")` calls and `requires` entries, so it misses the checks in `access.ts`, `keyDetailTabs.ts`, `KeyDetail.svelte` (the access list), `DashboardView.svelte`, `TpmPoliciesView.svelte` and `SigningKeysView.svelte`. `ALL_PERMISSIONS` has no `attestation_signing_keys:list`, which `nav.ts` requires; by the code, this test fails until it is added.
- The mocks prove what the console does with a response, not that the server sends it. The live tier is for that.

### Contrast checks

Every text and fill pair must reach 4.5 in both themes, at rest and hovered. Two tiers check it.

- From the tokens, in the unit tier, without a browser. `theme_contrast.test.ts` computes the ratio of each text colour that `app.css` sets on the surfaces it sits on: the state text colours on the three base surfaces, each fill with its content colour at rest and hovered, outline and ghost buttons, and the muted rules for labels, table headers, unselected tabs and placeholders, which use `--xkms-muted-text` (70%). `theme_tokens.test.ts` checks the token values and the theme choice. `state_text_classes.test.ts` reads the views and components: no `text-primary` or `link-primary` on text, no translucent text or opacity below 70%, and every `class="tabs` list has `tabs-border`. `secrets_contrast.test.ts` checks that each `text-base-content/NN` on the secrets screens reaches 4.5 on each base surface.
- On rendered screens, in the mocked API tier. `e2e/contrast.spec.ts` opens every screen in `xkms-light` and `xkms-dark`, signed in, and the sign-in and registration screens signed out. In the page, it takes every visible, enabled element with its own text, composites the background colours behind it through a canvas, which resolves oklch, `color-mix()` and alpha, and fails on a ratio below 4.5. It then hovers each link, button and tab and measures it again, with reduced motion so that no transition is caught halfway. It measures input placeholders through `::placeholder`, and the info, success and error toasts. On certificate authority, key, user and tenant detail, it fails when the selected tab looks the same as an unselected one on everything but the text colour: borders, pseudo-element borders, background, shadow, decoration and weight. It skips text over a background image or gradient. It also does not measure:
  - rows of FROST keys, image signing keys and PIV slots, which its mocks leave empty
  - controls that its identity may not use, such as **Rotate authority** and **Verify** on TPM policies
  - the hovered state of a control that cannot be hovered; the test names it in its output and in a "not hovered" annotation
  - tabs that its addresses do not open, such as **Export** on certificate detail and **Quotas** on tenant detail

  It uses no package beyond `@playwright/test`.

Like the rest of `web/app`, neither tier runs in CI while the unit is skipped.

| Variable | Default | Meaning |
|---|---|---|
| `BASE_URL` | unset | Uses this console and starts no server |
| `PW_WORKERS` | `4` | Parallel workers outside CI |
| `CI` | unset | One worker, two retries, and `test.only` is an error |
