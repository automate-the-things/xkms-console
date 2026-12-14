#!/usr/bin/env python3
"""trivy-npm-tar-exception.py v1: the web toolchain image's one accepted
scanner finding set, npm's own bundled tar (owner ruling: a stop gap until
npm ships the fix).

  trivy-npm-tar-exception.py <trivy.json> <exception.json> [--packument <file>]

<trivy.json> is `trivy image --format json` output, already limited to fixed
CRITICAL and HIGH findings (--ignore-unfixed --severity CRITICAL,HIGH).
<exception.json> is scripts/npm-tar-exception.json: the package, the path
inside the image, the reason and what to watch.

Exits 0 only when
  - every vulnerability is in the excepted package at the excepted path
    (npm's bundled tar), and
  - no npm release on the registry declares a tar whose lowest allowed
    version fixes one of those findings: once one exists the exception has
    expired, and the Node and npm pins move instead;
and exits 1 on any other finding (another package, another path, a secret,
a misconfiguration, a license), on an expired exception, and when the
registry cannot be read (the check fails closed).

The registry is read from the exception file's `registry` URL (the npm
package's abbreviated metadata), or from --packument, a saved copy, for
tests. HTTPS_PROXY applies as for any urllib request.
"""
import json
import re
import sys
import urllib.request


def die(msg):
    print("trivy-npm-tar-exception: " + msg, file=sys.stderr)
    sys.exit(1)


def ver(s):
    m = re.match(r"^\s*v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?\s*$", s or "")
    return tuple(int(x) for x in m.groups()) if m else None


def lowest(rng):
    """The lowest version a dependency range allows (^7.5.22 -> 7.5.22)."""
    m = re.search(r"(\d+)\.(\d+)\.(\d+)", rng or "")
    return tuple(int(x) for x in m.groups()) if m else None


def fixed_by(v, fixed):
    """True when tar version v carries one of the finding's fixes."""
    fs = [f for f in (ver(x) for x in re.split(r"[,\s]+", fixed or "")) if f]
    if not fs:
        return False
    if v[0] > max(f[0] for f in fs):
        return True
    return any(v[0] == f[0] and v >= f for f in fs)


def main():
    args = sys.argv[1:]
    packument = None
    if "--packument" in args:
        i = args.index("--packument")
        if i + 1 >= len(args):
            die("--packument needs a file")
        packument = args[i + 1]
        del args[i:i + 2]
    if len(args) != 2:
        die("usage: trivy-npm-tar-exception.py <trivy.json> <exception.json> [--packument <file>]")
    try:
        report = json.load(open(args[0]))
    except (OSError, ValueError) as e:
        die("cannot read the trivy report %s: %s" % (args[0], e))
    try:
        exc = json.load(open(args[1]))
    except (OSError, ValueError) as e:
        die("cannot read the exception file %s: %s" % (args[1], e))
    for k in ("package", "path", "reason", "watch", "registry"):
        if not isinstance(exc.get(k), str) or not exc[k].strip():
            die("the exception file has no %s" % k)
    pkg = exc["package"]
    root = exc["path"].strip("/") + "/"

    accepted = []
    refused = []
    for res in report.get("Results") or []:
        target = res.get("Target", "?")
        for v in res.get("Vulnerabilities") or []:
            p = (v.get("PkgPath") or "").lstrip("/")
            line = "%s %s %s %s in %s (%s)" % (v.get("Severity"), v.get("VulnerabilityID"), v.get("PkgName"),
                                               v.get("InstalledVersion"), p or target, v.get("FixedVersion"))
            if v.get("PkgName") == pkg and p.startswith(root):
                accepted.append((v, line))
            else:
                refused.append(line)
        for kind in ("Secrets", "Misconfigurations", "Licenses"):
            for f in res.get(kind) or []:
                refused.append("%s in %s: %s" % (kind[:-1].lower(), target, f.get("RuleID") or f.get("ID") or f.get("Name") or f.get("Title")))

    if refused:
        for line in refused:
            print("refused: " + line)
        die("%d finding(s) outside npm's bundled %s; only those are excepted" % (len(refused), pkg))
    if not accepted:
        print("trivy-npm-tar-exception: no finding in npm's bundled %s; the exception is unused and can be deleted" % pkg)
        return

    # Has the exception expired? Any npm release whose tar range starts at a
    # version that fixes one of the accepted findings ends it.
    try:
        if packument:
            meta = json.load(open(packument))
        else:
            req = urllib.request.Request(exc["registry"], headers={"Accept": "application/vnd.npm.install-v1+json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                meta = json.load(r)
        versions = meta["versions"]
    except Exception as e:  # noqa: BLE001 - any failure fails closed
        die("cannot read npm's releases from the registry (%s); the exception cannot be checked, so the scan refuses" % e)
    fixes = []
    for nv, m in versions.items():
        if "-" in nv or ver(nv) is None:
            continue
        lo = lowest(((m or {}).get("dependencies") or {}).get(pkg))
        if lo is None:
            continue
        hit = [v.get("VulnerabilityID") for v, _ in accepted if fixed_by(lo, v.get("FixedVersion"))]
        if hit:
            fixes.append((ver(nv), nv, m["dependencies"][pkg], hit))
    if fixes:
        fixes.sort()
        _, nv, rng, hit = fixes[0]
        die("npm %s declares %s %s, which fixes %s: the exception has expired; move the Node and npm pins (scripts/tool-pins.sh) to a release that bundles it and delete scripts/npm-tar-exception.json"
            % (nv, pkg, rng, ", ".join(hit)))
    for _, line in accepted:
        print("excepted: " + line)
    print("trivy-npm-tar-exception: %d finding(s) in npm's bundled %s excepted; no npm release bundles a fix yet (%s)"
          % (len(accepted), pkg, exc["watch"]))


main()
