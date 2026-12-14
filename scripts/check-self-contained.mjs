#!/usr/bin/env node
// check-self-contained: fail when the repository reaches outside itself at
// build time or tracks build output.
//
//   - a package.json dependency on a file: or link: path that leaves the
//     repository (go-xkms's `file:../../sdk/ts`);
//   - a go.mod replace onto a local path that leaves the repository
//     (go-xkms's `=> ../../`);
//   - a tracked file under a build-output or dependency directory (dist/,
//     node_modules/, coverage/, .deps/, bin/ at the root).
//
// Usage: node scripts/check-self-contained.mjs [repo-root]

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEP_FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides"];
const OUTPUT_DIRS = ["dist", "node_modules", "coverage", ".deps"];

// FETCHED is the directory `make deps` fills from pinned releases; a local
// dependency may point into it although nothing there is tracked.
const FETCHED = ".deps";

// resolves reports whether target, resolved from the directory dir (both
// repository-relative, POSIX), names something in this repository: a tracked
// directory (one holding the file `want`, when given) or a path under FETCHED.
// A path that leaves the repository, or that lands on nothing tracked (the
// go-xkms paths `../../sdk/ts` and `../../` at the import), does not.
function resolves(dir, target, tracked, want) {
  if (path.posix.isAbsolute(target)) return false;
  const joined = path.posix.normalize(path.posix.join(dir, target)).replace(/\/$/, "");
  if (joined === ".." || joined.startsWith("../")) return false;
  if (joined === FETCHED || joined.startsWith(FETCHED + "/")) return true;
  const prefix = joined === "." ? "" : joined + "/";
  if (want) return tracked.has(prefix + want);
  for (const f of tracked) if (f.startsWith(prefix)) return true;
  return false;
}

// checkPackageJSON returns the problems of one package.json at rel; tracked
// is the set of tracked files.
export function checkPackageJSON(rel, text, tracked) {
  const problems = [];
  const pkg = JSON.parse(text);
  const dir = path.posix.dirname(rel);
  for (const field of DEP_FIELDS) {
    for (const [name, spec] of Object.entries(pkg[field] ?? {})) {
      if (typeof spec !== "string") continue;
      const m = /^(file|link):(.*)$/.exec(spec);
      if (m && !resolves(dir, m[2], tracked)) {
        problems.push(`${rel}: ${field}.${name} "${spec}" reaches outside the repository`);
      }
    }
  }
  return problems;
}

// checkGoMod returns the problems of one go.mod at rel.
export function checkGoMod(rel, text, tracked) {
  const problems = [];
  const dir = path.posix.dirname(rel);
  let inBlock = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\/\/.*$/, "").trim();
    let body = null;
    if (inBlock) {
      if (line === ")") { inBlock = false; continue; }
      body = line;
    } else if (/^replace\s*\($/.test(line)) {
      inBlock = true;
      continue;
    } else if (line.startsWith("replace ")) {
      body = line.slice("replace ".length).trim();
    }
    if (!body || !body.includes("=>")) continue;
    const target = body.split("=>")[1].trim().split(/\s+/)[0];
    const local = target.startsWith("./") || target.startsWith("../") || target.startsWith("/");
    if (local && !resolves(dir, target, tracked, "go.mod")) {
      problems.push(`${rel}: replace "${body}" reaches outside the repository`);
    }
  }
  return problems;
}

// checkTracked returns the problems of the tracked file list.
export function checkTracked(files) {
  const problems = [];
  for (const f of files) {
    const parts = f.split("/");
    const hit = parts.slice(0, -1).find((p) => OUTPUT_DIRS.includes(p)) ?? (parts[0] === "bin" && parts.length > 1 ? "bin" : null);
    if (hit) problems.push(`${f}: build output or dependency tracked (${hit}/)`);
  }
  return problems;
}

// check runs every check over the tracked files of root.
export function check(root, files, read) {
  const problems = checkTracked(files);
  const tracked = new Set(files);
  for (const f of files) {
    const base = path.posix.basename(f);
    if (base === "package.json") problems.push(...checkPackageJSON(f, read(f), tracked));
    if (base === "go.mod") problems.push(...checkGoMod(f, read(f), tracked));
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  const problems = check(root, files, (f) => readFileSync(path.join(root, f), "utf8"));
  if (problems.length) {
    for (const p of problems) console.error(p);
    process.exit(1);
  }
  console.log(`self-contained: ${files.length} tracked files checked`);
}
