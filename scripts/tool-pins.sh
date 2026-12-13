# shellcheck shell=sh
# web-tool-pins: v1.0. Copy VERBATIM to scripts/tool-pins.sh in every web
# project (handbook software/conventions/gui-projects.md §2). The ONE place
# the Node, npm and Playwright versions are stated for every web project:
# the toolchain image's Dockerfile and build/web.mk read this file, and
# `make deps` fails when package.json disagrees with it. A bump is a handbook
# change to this file, rolled into every web project in one PR each.
#
# Node 26 LTS: the one Node line in Active LTS (to 2027-10-20; security
# fixes to 2029-04-30). Node 20 is past its end of life, 22 and 24 are in
# maintenance and end first. NPM is the npm that Node release bundles, so the
# image installs no second npm and its version follows the Node pin.

export NODE_VERSION=26.15.0
# SHA-256 of node-v<NODE_VERSION>-linux-<arch>.tar.xz, from the release's
# SHASUMS256.txt.
export NODE_SHA256_X64=8cca2e7a67e8e7d21ba7929638b18c5ad1c77a3229c1105b687dd1522b7c3fc6
export NODE_SHA256_ARM64=9e5b85bcf94d014fa1790a3215f9d72974ad5832fa9f9b9459fa01d415fd30af
export NPM_VERSION=11.21.3

# The Playwright release whose operating-system browser dependencies the
# image carries. package.json pins @playwright/test to exactly this version.
export PLAYWRIGHT_VERSION=1.66.0

# The base image, by digest (ubuntu 24.04, Playwright's primary platform).
export BASE_IMAGE=ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391
