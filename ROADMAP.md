# xkms-console roadmap

> **Status: REFERENCE** · Last verified: 2026-12-26
> The order of the features in [docs/SPEC.md](docs/SPEC.md). The issue tracker is the backlog.

## Mission

Give operators of go-xkms one console in the browser, and screens that other applications can mount,
to manage keys, certificates, TPM policies, secrets, users and tenants.

## Milestones

- **Dev complete** — open: every open issue of this repository is in it.

## Complete

No feature is complete: CI does not build or test `web/app` or the desktop shell yet, and there is no release.

## Now

- **standalone-build** — every unit builds, tests and releases from this repository — [#11](../../issues/11) — blocked: go-xkms does not publish `@go-xkms/svelte-auth` (go-xkms [#3806](https://github.com/automate-the-things/go-xkms/issues/3806))
- **web-console-access** — invitations, creating users and tenants, and role gating on every user and tenant control — [#12](../../issues/12) — blocked: `standalone-build`; creating users and tenants, and invitations, also go-xkms [#4054](https://github.com/automate-the-things/go-xkms/issues/4054)
- **secrets-views** — text with sufficient contrast on every screen — [#5](../../issues/5) — open
- **desktop-shell** — current first-party dependencies, then the move to go-xkms as the desktop app of `xkmsctl` — [#3](../../issues/3), [#13](../../issues/13), [#30](../../issues/30) — open; the move is blocked: go-xkms [#4055](https://github.com/automate-the-things/go-xkms/issues/4055)
- **desktop-shell** — the user that the launch token signs in — [#24](../../issues/24) — blocked: [#11](../../issues/11) for the test with the built console
- **docs-match-main** — the documentation describes what main does today — [#14](../../issues/14) — open

## Next

- **sign-in** — the sign-in and registration screens tested in CI, then the shared sign-in packages with no token in browser storage — [#11](../../issues/11), [#31](../../issues/31) — blocked: `standalone-build`, go-xkms [#4053](https://github.com/automate-the-things/go-xkms/issues/4053)
- **console-shell** — navigation, search, overview and settings tested in CI, and the class of the link shown — [#11](../../issues/11), [#32](../../issues/32) — blocked: `standalone-build`
- **keys** — the key, FROST and image signing key screens tested in CI, and algorithm lists read from the server — [#11](../../issues/11), [#32](../../issues/32) — blocked: `standalone-build`
- **certificates** — the certificate and certificate authority screens tested in CI — [#11](../../issues/11) — blocked: `standalone-build`
- **tpm-policies** — the TPM policy screen tested in CI — [#11](../../issues/11) — blocked: `standalone-build`
- **console-shell**, **keys**, **certificates**, **tpm-policies**, **secrets-views** — the open requirements of these rows, and one copy of each shared function — [#26](../../issues/26) — blocked: `standalone-build`
- **system-screens** — the backends, PIN and PIV screens tested in CI — [#11](../../issues/11) — blocked: `standalone-build`

## Later

- **console-package** — a signed, versioned console bundle that go-xkms can embed — [#10](../../issues/10) — open for the check of the bundle; the release is blocked: `standalone-build`, handbook [#363](https://github.com/automate-the-things/handbook/issues/363)
- **screen-packages** — the console's screens as a package that the consoles above mount — [#27](../../issues/27) — blocked: `console-package`, go-xkms [#4054](https://github.com/automate-the-things/go-xkms/issues/4054)
- **screens-for-the-client-app** — the released screens in the desktop app of `xkmsctl` — [#28](../../issues/28) — blocked: `screen-packages`, go-xkms [#4055](https://github.com/automate-the-things/go-xkms/issues/4055)
- **console-kit** — tables, dialogs, form fields and theme from the shared kit — [#29](../../issues/29) — blocked: `standalone-build` and a first release of the kit
- **browser-only** — the console served by `xkmsd` to a browser only, with no desktop program here — [#30](../../issues/30) — blocked: `console-package`, go-xkms [#4055](https://github.com/automate-the-things/go-xkms/issues/4055)
- **invite-redemption** — an invited person joins through the console — [#6](../../issues/6) — blocked: `standalone-build`, go-xkms [#4200](https://github.com/automate-the-things/go-xkms/issues/4200)

## Future

No feature is in this section.

## Dependencies

- Upstream: `@go-xkms/svelte-auth`, pinned at v0.67.0-alpha; needs the first go-xkms release that publishes it.
- Upstream: `@go-xkms/sdk`, pinned at v0.67.0-alpha, which does not have it; first published in v0.69.0-alpha.
- Upstream: the xkmsd server binary for the live-server tests, not pinned; go-xkms releases have it.
- Upstream: the go-xkms Go module in `web/desktop`, pinned at v0.67.0-alpha; the needed version is set in [#3](../../issues/3).
- Downstream: go-xkms, which will embed the bundle from `console-package`.
- Standards watch: no draft standard is pinned.
