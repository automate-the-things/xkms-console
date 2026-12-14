// Tests of check-self-contained.mjs: the cases go-xkms's import carried
// (a file: SDK at a path this repository does not have, a go.mod replace onto
// ../../, a committed dist/) fail, and their in-repository forms pass.

import { test } from "node:test";
import assert from "node:assert/strict";
import { check, checkGoMod, checkPackageJSON, checkTracked } from "./check-self-contained.mjs";

const tracked = new Set(["web/app/package.json", "web/desktop/go.mod", "web/desktop/sub/go.mod", "vendor/x/index.js"]);

test("a file: dependency on a path this repository does not have fails", () => {
  const pkg = JSON.stringify({ dependencies: { "@go-xkms/sdk": "file:../../sdk/ts" } });
  assert.equal(checkPackageJSON("web/app/package.json", pkg, tracked).length, 1);
});

test("a file: dependency that leaves the repository fails", () => {
  const pkg = JSON.stringify({ dependencies: { "@go-xkms/sdk": "file:../../../go-xkms/sdk/ts" } });
  assert.equal(checkPackageJSON("web/app/package.json", pkg, tracked).length, 1);
});

test("a file: dependency into .deps or onto a tracked directory passes", () => {
  const pkg = JSON.stringify({
    dependencies: { "@go-xkms/sdk": "file:../../.deps/go-xkms/sdk/ts", vite: "^8.4.2" },
    devDependencies: { local: "link:../../vendor/x" },
  });
  assert.deepEqual(checkPackageJSON("web/app/package.json", pkg, tracked), []);
});

test("an absolute file: dependency fails", () => {
  const pkg = JSON.stringify({ devDependencies: { x: "file:/opt/x" } });
  assert.equal(checkPackageJSON("package.json", pkg, tracked).length, 1);
});

test("a go.mod replace onto a path without a tracked go.mod fails, in a block or alone", () => {
  const mod = [
    "module example.com/m",
    "replace (",
    "\tgithub.com/jeremyhahn/go-xkms => ../../",
    "\tgithub.com/jeremyhahn/go-xkms/sdk/go => ../../sdk/go // comment",
    ")",
    "replace github.com/jeremyhahn/go-xkms/xkey => ../../../xkey",
  ].join("\n");
  assert.equal(checkGoMod("web/desktop/go.mod", mod, tracked).length, 3);
});

test("a go.mod replace onto a module version or a tracked module passes", () => {
  const mod = [
    "module example.com/m",
    "replace github.com/google/go-tpm => github.com/jeremyhahn/go-tpm v0.0.0-20261108040111-edb18e51d83f",
    "replace example.com/sub => ./sub",
  ].join("\n");
  assert.deepEqual(checkGoMod("web/desktop/go.mod", mod, tracked), []);
});

test("tracked build output fails and source passes", () => {
  assert.equal(checkTracked(["web/app/dist/index.html"]).length, 1);
  assert.equal(checkTracked(["web/app/node_modules/x/index.js"]).length, 1);
  assert.equal(checkTracked([".deps/go-xkms/sdk/ts/package.json"]).length, 1);
  assert.equal(checkTracked(["bin/xkms-console"]).length, 1);
  assert.deepEqual(checkTracked(["web/app/src/dist.ts", "web/desktop/frontend/embed.go", "scripts/bin.sh"]), []);
});

test("check reads each package.json and go.mod of the tracked list", () => {
  const files = {
    "web/app/package.json": JSON.stringify({ dependencies: { s: "file:../../sdk/ts" } }),
    "web/desktop/go.mod": "module m\nreplace a => ../../\n",
    "README.md": "",
  };
  const problems = check(".", Object.keys(files), (f) => files[f]);
  assert.equal(problems.length, 2);
});
