# Web console: user guide

> **Status: NORMATIVE** · Scope: using the xKMS console in a browser · Last verified: 2026-12-23
> Conflicts with this document are defects. Fix them here first.

## Before you start

- The address of the console, from your administrator. The server has it at `/ui/`, for example `https://kms.example.com/ui/`.
- A passkey, or a certificate that your administrator enrolled.

What you see depends on your role and on the features of the server. A page you cannot use is missing from the menu. An action you cannot use is missing or disabled; most disabled ones say why in a tooltip.

## Sign in

| You have | Do this |
|---|---|
| A passkey | Enter your email address and choose **Sign in with passkey** |
| An enrolled certificate | Choose **Sign in with certificate** and pick it in the browser's dialog |
| No account | Choose **Create an account**, enter your email address and, if you want, a display name, then create the passkey. The server may refuse new accounts |

A button is missing when the server or your browser does not support that method. **Create an account** needs passkeys.

## Find your way

- **Search**, or Ctrl K (Cmd K on a Mac), finds pages, keys, certificates, TPM policies and users.
- The lock in the top bar shows whether the tenant's storage is sealed, unsealed or unknown.
- **Dashboard** opens first. It shows whether the service is healthy, its version, and how many keys, certificates and backends you can list.
- The tenant list appears when you can see more than one tenant. It changes the lock only, not the data on the pages.
- **Toggle theme** changes between dark and light. At first the console follows your system.

## Keys

- **Generate a key**: open **Keys**, choose **+ Generate**, enter a key ID, and pick the backend and key type.
- **Import a key**: choose **Import** and follow the steps.
- **Use a key**: open it from the list and go to **Operations** to sign, verify, encrypt, decrypt, wrap, derive, transfer or attest. An operation that the key or your role does not allow is disabled and says why.
- **Rotate a key**: open the key, go to **Policy** and choose **Rotate**. Earlier versions still decrypt and verify.
- **Delete a key**: open the key, go to **Lifecycle** and choose **Delete**. The key is deleted at once; the console does not ask you to confirm.
- **FROST** lists the threshold key shares that the server stores. The server must have its FROST backend enabled. You can copy a group public key, check a finished signature with **Verify**, and add one participant's share with **Import**. **Import** needs the complete key package as JSON and replaces a stored key with the same ID. **Delete** acts at once, without confirmation.
- **FROST: what does not work yet.** **Generate** fails: the server refuses the algorithm names that the page sends, and with dealer mode off it also needs a participant number that the page does not ask for. The console cannot sign with a FROST key, export its package, show a detail page for it, generate one without a dealer, or replace or refresh its shares.
- **Image signing keys** sets which key signs a repository. **Resolve** shows the key for a repository name.

## Certificates

- **Certificates** lists them. Open one to see its chain, download it as PEM or as a TLS bundle, or delete it.
- **Certificate Authority** issues a certificate, signs a certificate request, revokes by serial number, and downloads the CA chain and the revocation list. To revoke, type the serial number again.
- **Issue** gives you the certificate only, not a private key. If you hold the key, use **Sign CSR**.

## TPM policies

A policy sets the conditions for using a key: PCR values, an object password, a TPM locality. Choose **Create policy**, then **Bind key** to make a key that follows it. **Verify** checks a policy. To delete one, type its name. Rotating the policy authority makes every existing approval invalid.

## Secrets

**Passwords** is your vault.

1. The first time, create it with a passphrase of at least 8 characters, or with a passkey.
2. Store the recovery code. It is shown once.
3. Later, unlock with the passphrase, the passkey or the xKey browser extension. If you lose them, choose **Use recovery code**.
4. **Vault factors** adds, changes or removes ways to unlock. **Lock** closes the vault. **Remove** on a factor acts at once.

A recovery code works once. After you use it, store the new one.

**Platform Secrets** stores sealed values for the platform. **OIDC Credentials** holds logins that the server keeps fresh; **Copy token** copies an access token. **SSH** generates and deletes SSH keys.

## Users and tenants

- **Users** creates, enables, disables and deletes users. **Delete** acts at once; the console does not ask you to confirm.
- Open a user to see the roles and passkeys, and to bind a certificate. A binding needs an end date and the thumbprint of the certificate's public key, which is not the certificate fingerprint. The page shows the command that prints it.
- **Tenants** creates tenants. Open one to change its quotas and entitlements. Saving replaces all the values, and the page does not show the current ones.
- Only an administrator of the system tenant can see or change a tenant's TPM mode.

## System

- **Backends** shows each key store and what it can do.
- **PIN** changes the security officer PIN and the user PIN, and clears a lockout.
- **PIV** lists the slots of a smart card.
- **Settings** shows your session, your theme and the server's features. After your role changes, choose **Reload session**.

## Troubleshooting

| Problem | What to do |
|---|---|
| "Can't reach the server. Check your network connection, then try again." | Check your network and the address |
| "Sign-in failed. Check your details and try again." | Check the email address, and that you use the passkey made for this server. The message is the same whether or not the account exists |
| "Your certificate isn't recognised." | Ask your administrator to enroll the certificate |
| "Your browser did not send a certificate" | Install the certificate in the browser, then reload the page and pick it |
| "This server doesn't accept a new account for this email address" | Ask your administrator for an account |
| "Sign-in is not turned on for this server" | Ask your administrator |
| A page is missing | Your role or the server does not have it. See **Settings** |
| A link opens a page with an access error | Your role does not allow that page |
