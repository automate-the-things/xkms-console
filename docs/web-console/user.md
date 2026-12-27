# Web console: user guide

> **Status: NORMATIVE** · Scope: using the xKMS console in a browser · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

## Before you start

- The address of the console, from your administrator. The server has it at `/ui/`, for example `https://kms.example.com/ui/`.
- A passkey, or a certificate that your administrator enrolled.

What you see depends on your role and on the features of the server. Most pages you cannot use are missing from the menu. **Certificate Authority**, **TPM Policies** and **Platform Secrets** depend on the server only, so they can be there when your role cannot use them. Most actions you cannot use are missing or disabled, and most disabled ones say why in a tooltip. If you can still choose one, the server refuses it and the page shows the error.

## Sign in

| You have | Do this |
|---|---|
| A passkey | Enter your email address and choose **Sign in with passkey** |
| An enrolled certificate | Choose **Sign in with certificate** and pick it in the browser's dialog |
| No account | Choose **Create an account**, enter your email address and, if you want, a display name, then create the passkey. The server may refuse new accounts |

A button is missing when the server or your browser does not support that method. **Create an account** needs passkeys.

If you reload the page, the console can ask you to sign in again. To end your session, sign out: do not rely on a reload to end it. **Sign out** is in the top bar.

## Find your way

The menu has groups. Choose a group to open it, then choose a page:

| Group | Pages |
|---|---|
| **Overview** | Dashboard |
| **Keys** | Keys, FROST, Image signing keys |
| **Certificates** | Certificates, Certificate Authority |
| **Devices** | TPM Policies |
| **Secrets** | Passwords, Platform Secrets, OIDC Credentials |
| **SSH** | SSH |
| **Access** | Users, Tenants |
| **System** | Backends, PIN, PIV, Settings |

A backend is a key store of the server. Each key and each certificate is on one backend.

- **Search**, or Ctrl K (Cmd K on a Mac), finds pages, keys, certificates, TPM policies and users. A result opens the page that lists the item, not the item itself. Only the first page of keys and certificates of each backend is searched, and only if your role has `backends:list`. A list that fails to load is left out without a message. The results follow your typing after a short delay: press Enter only when they match what you typed.
- The symbol next to the tenant in the top bar shows the state of the tenant's storage. Its tooltip says **Barrier sealed**, **Barrier unsealed** or **Barrier state unknown**.
- **Dashboard** opens first. It shows whether the service is healthy, its version, and how many keys, certificates and backends you can list.
- The tenant list appears when you can see more than one tenant. It changes that symbol only, not the data on the pages.
- **Toggle theme** changes between dark and light. At first the console follows your system.

## Keys

- **Generate a key**: open **Keys**, choose **+ Generate**, enter a key ID, and pick the backend and key type. You need `backends:list` as well as `keys:create`. Leave **TPM policy** at **platform** unless the key must follow a policy of your own. Select **Exportable** only if the raw key may leave the backend.
- **Same key ID on two backends**: the console always opens the first one, whichever row you choose. Check the backend on the key page before you rotate or delete. Use `xkmsctl` with `--backend` for the other key.
- **The list shows only the first page of each backend**, 25 entries by default. A key that is not in the list cannot be opened in the console, by search or by link. The count on the Dashboard includes it.
- **Import a key**: have the key material ready on the machine that holds it, and a tool there that can wrap it.
  1. Choose **Import**. Enter the backend, the key ID, the key type and the wrapping algorithm, then choose **Get wrapping parameters**.
  2. Copy the wrapping public key. On the machine that holds the key, wrap the key with it and with the algorithm shown. If an expiry time is shown, finish before it. Choose **Continue**.
  3. Paste the wrapped key as base64, or load it from a file. Choose **Import key**.

  **Wrap plaintext material here instead**, in the last step, sends the unprotected key through your browser to the server. Use it only if this browser already had the key.
- **Use a key**: open it from the list and go to **Operations** to sign, verify, encrypt, decrypt, wrap, derive, transfer or attest. An operation that the key or your role does not allow is disabled and says why. **Transfer** and **Attestation** do not check your role or the key type: they show the server's error after you try. When the current version of the key is retired, every operation is disabled. When it is disabled, only **Verify** can work. **Versions** shows the state of each version; the console cannot change it.
- **Sign and verify**: the message is text. To verify, choose the hash that was used to sign.
- **Encrypt**: with a symmetric key, keep every value of the result, and the additional authenticated data if you entered any. **Decrypt** needs them all. The console cannot decrypt what an RSA key encrypted.
- **Decrypt data that is not text**: choose **Show base64** before you choose **Copy**. The page first shows the result as text, and **Copy** then copies altered bytes when the data is not text.
- **Export raw key material**: this shows the key as plain text on the page. Under **Operations**, **Attestation**, choose **Export material**. This works only for an exportable symmetric key on a backend that allows it, and the section is missing without `keys:export`. To move a key, prefer the wrapped export under **Transfer**.
- **Rotate a key**: the console does not ask you to confirm. Open the key, go to **Policy** and choose **Rotate**. The key is rotated at once. Earlier versions still decrypt and verify. If the key has a certificate, issue a new one: the old one still certifies the earlier version.
- **Delete a key**: the console does not ask you to confirm, so check the key ID and the backend first. Open the key, go to **Lifecycle** and choose **Delete**. The key is deleted at once.
- **FROST** lists the threshold key shares that the server stores. The server must have its FROST backend enabled. You can copy a group public key, check a finished signature with **Verify**, and add one participant's share. Adding a share replaces a stored key with the same ID. Choose **Import** and paste the complete key package as JSON. **Delete** acts at once, without confirmation.
- **FROST: what does not work yet.** **Generate** fails: the server refuses the algorithm names that the page sends, and with dealer mode off it also needs a participant number that the page does not ask for. The console cannot sign with a FROST key, export its package, show a detail page for it, generate one without a dealer, or replace or refresh its shares.
- **Image signing keys** sets which key signs the images of a repository. A repository without a binding uses the tenant's release key. **+ Bind** and **Unbind** need `attestation_signing_keys:bind`. In **+ Bind**, type the key ID: the console cannot list the keys there today. **Resolve** shows the key for a repository name. To unbind a key, choose **Unbind** and type the repository name.

## Certificates

- **Certificates** lists them. Open one to see its chain. **Export** downloads it as PEM or as a TLS bundle. To delete it, choose **Delete**: you need `certs:revoke`, and you type its name. The key is kept.
- **Certificate Authority** (CA) issues a certificate, signs a certificate request, revokes by serial number, and downloads the CA chain and the revocation list. A revocation cannot be undone. To revoke, open **Revoke and CRL**, enter the serial number, pick a reason and type the serial number again. It needs `certs:revoke`. **Generate CRL** makes a new revocation list and downloads it. **Check status** says whether a serial number is revoked; it needs `certs:read`.
- **Issue** and **Sign CSR** need `certs:issue`. Enter the common name, or paste the certificate request (CSR) as PEM. Pick the profile, **server** or **client**, and the validity in days. Then download the result.
- **Issue** gives you the certificate only, not a private key, although the page says that the key is returned. If you hold the key, use **Sign CSR**.

## TPM policies

A policy sets the conditions for using a key: PCR values, an object password, a TPM locality.

1. Choose **Create policy** and enter a name. **Simple** approves the values that the selected PCRs have now. **Advanced** combines conditions in branches: one branch that holds is enough, and all conditions of that branch must hold.
2. Choose **Bind key** on the policy to make a key that follows it. This needs `keys:create`.

The new key is ECDSA P-256 or RSA 2048, on the backend `tpm2`. **Verify** checks a policy. **Revoke** acts at once, without confirmation. So does the **On** or **Off** button under **Auto-unseal**, which switches it. Deleting a policy cannot be undone, and the keys and sealed objects bound to it must be unbound first. The number under **Bound objects** opens the list of them; the console cannot unbind them. To delete the policy, type its name.

**Rotate authority** signs every approved policy again, and the keys keep working. The console's dialog says that you must approve the policies again, which is not correct.

A revoked policy stays revoked until it is approved again. **Re-approve** does that for a policy without PCR values. For a policy with PCR values, run `xkmsctl tpm policy update <name> --branch <branch> --reference-values <file>` for each branch. The file is a signed CoRIM.

## Secrets

**Passwords** is your vault.

1. The first time, create it with a passphrase of at least 8 characters, or with a passkey.
2. Store the recovery code, then choose **I have stored it**. It is shown once.
3. Later, unlock with the passphrase, the passkey or the xKey browser extension. **Unlock with passkey** and **Unlock with xKey** are there only when the vault has such a factor. If you lose your factors, choose **Use recovery code**, enter the code, and choose a new passphrase or a new passkey.
4. A factor is one way to open the vault. With the vault unlocked, **Vault factors** adds a passphrase or a passkey, changes a passphrase, and removes a factor. **Remove** acts at once, without confirmation. The server refuses to remove the recovery code or the last other factor, of any kind. PIV cards, certificate keys and TPM keys are added with xKey or `xkmsctl`. **Lock** closes the vault.

A recovery code works once. After you use it, store the new one. Recovery does not remove the old factors: a lost passphrase or passkey still opens the vault until you remove it in **Vault factors**.

**Add entry** stores a name, a username and a password. **Show** reveals a password. An entry cannot be edited: note what you want to keep, delete it and add it again. A deleted entry cannot be restored. To delete it, type its name.

**Platform Secrets** stores sealed values for the platform. **Show** reveals a value and **Reseal** seals it again. **OIDC Credentials** holds logins for other services. To add one, choose **Create credential**, enter a name, and pick who can use it (**Shared with the tenant** or **Personal (only me)**) and the provider. Then use the method that the provider offers: with **Device login**, open the link that the page shows and enter the code before it expires; with **Import tokens**, paste the token. The server refreshes a login that has a refresh token. A long-lived token, or a token imported without a refresh token, is not refreshed: replace it before it expires. When the status is **re-login required** or **expired**, use **Log in** or **Import** again. **Copy token** copies an access token. **SSH** generates and deletes SSH keys. The private key stays on the server: to connect, use the xkey client, or another SSH client through the xkey agent. A deleted platform secret or SSH key cannot be restored, and clients that sign in with the SSH key stop working. When you delete an OIDC login, the consumers that use it get no more access tokens. To delete an item on these pages, type its name.

## Users and tenants

- **Users** enables, disables and deletes users. **Disable** and **Delete** act at once; the console does not ask you to confirm. **Creating a user fails today**: the server requires an email address, and the page has no field for one. Use `xkmsctl user register <username> --email <address>` instead. It creates a pending account and shows an activation link once. Send the link to the user.
- Open a user to see the roles and passkeys, and to bind a certificate under **Certificate bindings**. This needs `users:read`, and `users:update` to bind. A binding needs an end date and the thumbprint of the certificate's public key, which is not the certificate fingerprint. The page shows the command that prints it. The console sends the end date as 00:00 UTC at the start of that day. The page does not list the bindings a user has, and cannot remove one.
- **Tenants** lists tenants. Creating one fails with go-xkms v0.68.0-alpha and later: the server requires a first administrator, and the page has no field for one. Open a tenant to change its quotas and entitlements. The page does not show the current values, and saving replaces them all. So find out the current values first, then enter every one: **Save quotas** and **Save entitlements** stay disabled until you do.
- Only a user of the system tenant can see or change a tenant's TPM mode. To see it, the role needs `tenants:read`; to change it, `tenants:set_tpm_mode`. **Change mode** acts at once, without confirmation. The server refuses the change while the tenant has TPM policies, keys or sealed objects.

## System

- **Backends** shows each key store and what it can do.
- **PIN** changes the security officer PIN and the user PIN, and clears a lockout. To change a PIN, enter the current and the new one. **Reset lockout** needs the security officer PIN (SO PIN). All three need `pin:write`.
- **PIV** is meant to list the slots of a smart card. **It shows an error for every backend today**: xkmsd does not start its PIV manager (go-xkms v0.67.0-alpha and v0.70.98-alpha). The error tells you to check the card reader and the card, which does not help.
- **Settings** shows your session, your theme and the server's features. After your role changes, choose **Reload session**.

## Troubleshooting

| Problem | What to do |
|---|---|
| "Can't reach the server. Check your network connection, then try again." | Check your network and the address |
| "Sign-in failed. Check your details and try again." | Check the email address, and that you use the passkey made for this server. The message is the same whether or not the account exists |
| "Your certificate isn't recognised." | Ask your administrator to enroll the certificate |
| "No passkey is available on this device" | Use a browser that supports passkeys, or the device or security key that holds your passkey. Or choose **Sign in with certificate**, if it is there |
| "Certificate sign-in failed" or "Account creation failed" | Try again. If it happens again, ask your administrator |
| "Your browser did not send a certificate" | Install the certificate in the browser, then reload the page and pick it |
| "This server doesn't accept a new account for this email address" | If you already have a passkey, sign in with it. Otherwise ask your administrator for an account |
| "Sign-in is not turned on for this server" | Ask your administrator |
| "This server doesn't accept new passkeys" | Ask your administrator to create your account |
| "This browser can't create a passkey" | Open the console in a browser or on a device that supports passkeys |
| "The server couldn't accept these details" | Check the email address and the display name, then try again |
| "Your passkey was created but no session came back" | Choose **Sign in** and use the new passkey |
| "The passkey prompt was closed before your passkey was created" | Choose **Create an account** again |
| "Cannot list backends (needs backends:list)" on Certificates | The page could not list the backends. The text after the colon says why. If it is about access, ask your administrator for `backends:list` |
| The page stays empty | The browser may block stored data for this address. Allow it, then reload the page |
| "This screen is planned for a later delivery phase", under the title "Not found" | The address is wrong. Choose a page from the menu |
| Most pages are missing from the menu | Open **Settings**. If it says "Could not load your session", the console is already trying again. If it does not recover, sign out and sign in again, or ask your administrator |
| "Key … was not found." | The key does not exist, or it is past the first page of its backend. Use `xkmsctl` for it |
| **Keys** shows only an error | The page needs `backends:list`, and it shows no key when the list of one backend fails. Read the error, then ask your administrator |
| A certificate is missing from the list | The console leaves out a backend whose list fails, without a message. Compare with `xkmsctl`, or ask your administrator |
| A page is missing | Your role or the server does not have it. See **Settings** |
| A link opens a page with an access error | Your role does not allow that page |
