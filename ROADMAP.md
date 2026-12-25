# xkms-console roadmap

> **Status: REFERENCE** · Last verified: 2026-12-24
> The order of the features in [docs/SPEC.md](docs/SPEC.md). The issue tracker is the backlog.

## Mission

Give operators of go-xkms one console, in the browser and on the desktop,
to manage keys, certificates, TPM policies, secrets, users and tenants.

## Milestones

- **Dev complete** — open: every open issue of this repository is in it.

## Complete

No feature is complete: CI does not build or test `web/app` or the desktop shell yet, and there is no release.

## Now

- **standalone-build** — every unit builds, tests and releases from this repository — [#11](../../issues/11) — blocked: go-xkms does not publish `@go-xkms/svelte-auth` (go-xkms [#3806](https://github.com/automate-the-things/go-xkms/issues/3806))
- **web-console-access** — invitations, creating users and tenants, and role gating on every user and tenant control — [#12](../../issues/12) — blocked for invitations only: the go-xkms SDK has no invitation client
- **secrets-views** — text with sufficient contrast on every screen — [#5](../../issues/5) — open
- **desktop-shell** — current first-party dependencies, and API calls that reach the chosen server — [#3](../../issues/3), [#13](../../issues/13) — open
- **docs-match-main** — the documentation describes what main does today — [#14](../../issues/14) — open

## Next

- **sign-in** — the sign-in and registration screens tested in CI — [#11](../../issues/11) — blocked: `standalone-build`
- **console-shell** — navigation, search, overview and settings tested in CI — [#11](../../issues/11) — blocked: `standalone-build`
- **keys** — the key, FROST and image signing key screens tested in CI — [#11](../../issues/11) — blocked: `standalone-build`
- **certificates** — the certificate and certificate authority screens tested in CI — [#11](../../issues/11) — blocked: `standalone-build`
- **tpm-policies** — the TPM policy screen tested in CI — [#11](../../issues/11) — blocked: `standalone-build`
- **system-screens** — the backends, PIN and PIV screens tested in CI — [#11](../../issues/11) — blocked: `standalone-build`

## Later

- **console-package** — a signed, versioned console bundle that go-xkms can embed — [#10](../../issues/10) — blocked: `standalone-build`
- **invite-redemption** — an invited person joins through the console — [#6](../../issues/6) — blocked: the go-xkms SDK has no invitation client

## Future

No feature is in this section.

## Dependencies

- Upstream: `@go-xkms/svelte-auth`, pinned at v0.67.0-alpha; needs the first go-xkms release that publishes it.
- Upstream: `@go-xkms/sdk`, pinned at v0.67.0-alpha, which does not have it; first published in v0.69.0-alpha.
- Upstream: the xkmsd server binary for the live-server tests, not pinned; go-xkms releases have it.
- Upstream: the go-xkms Go module in `web/desktop`, pinned at v0.67.0-alpha; the needed version is set in [#3](../../issues/3).
- Downstream: go-xkms, which will embed the bundle from `console-package`.
- Standards watch: no draft standard is pinned.
