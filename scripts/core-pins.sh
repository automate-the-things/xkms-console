# shellcheck shell=sh
# web-core-pins: v1.0. Copy to scripts/core-pins.sh in a web project and set
# the three values (handbook software/conventions/gui-projects.md §3). The
# core project's server release the e2e tests run against. The core SDK
# package is pinned in package.json and package-lock.json, not here.
#
# CORE_REPO              <owner>/<repository> of the core project
# CORE_SERVER_VERSION    the core release, without its v; `none` while the
#                        core project publishes no server release (the e2e
#                        job then skips, with that one reason)
# CORE_SERVER_SHA256_X64 SHA-256 of
#                        <core>-server-<version>-linux-amd64.tar.gz, from
#                        the release's .sha256 asset; empty with `none`

export CORE_REPO=automate-the-things/CUSTOMIZE
export CORE_SERVER_VERSION=none
export CORE_SERVER_SHA256_X64=
