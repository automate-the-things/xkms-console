// Tests of check-bundle.mjs: each writes a bundle under os.tmpdir() and checks
// it. The good bundle has the shape of Vite's output with base "./".

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkBundle } from "./check-bundle.mjs";

const SCRIPT = fileURLToPath(new URL("./check-bundle.mjs", import.meta.url));

const html = (head) => `<!DOCTYPE html>\n<html lang="en">\n<head>\n${head}\n</head>\n<body><div id="app"></div></body>\n</html>\n`;
const ENTRY = '<script type="module" crossorigin src="./assets/index.js"></script>';

const GOOD = {
  "index.html": html(`${ENTRY}\n<link rel="stylesheet" crossorigin href="./assets/index.css">`),
  "assets/index.js": "export {};\n",
  "assets/index.css": '@font-face{src:url(./font.woff2) format("woff2")}\n',
  "assets/font.woff2": "font",
};

// bundle writes files into a new directory, which is removed after the test t.
function bundle(t, files) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "check-bundle-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}

// withHead and withCSS return the good bundle with one more line in the head
// of index.html or in the style sheet.
const withHead = (line) => ({ ...GOOD, "index.html": html(`${ENTRY}\n${line}`) });
const withCSS = (line) => ({ ...GOOD, "assets/index.css": `${line}\n` });

// refused asserts that the bundle has exactly one problem and that it matches.
function refused(t, files, want) {
  const problems = checkBundle(bundle(t, files));
  assert.equal(problems.length, 1, `want one problem matching ${want}, got ${JSON.stringify(problems)}`);
  assert.match(problems[0], want);
}

const accepted = (t, files) => assert.deepEqual(checkBundle(bundle(t, files)), []);

test("a bundle with index.html and relative references that exist passes", (t) => {
  accepted(t, GOOD);
  accepted(t, { ...withHead("<link rel=icon href=my%20icon.svg?v=1#a>"), "my icon.svg": "<svg/>" });
  accepted(t, { ...withCSS("a{background:url( '../logo.svg?v=1' )}"), "logo.svg": "<svg/>" });
  // What only looks like a reference is not read as one.
  accepted(t, withHead('<!-- <img src="/x.png"> --><script>const a = \'<img src="/x.png">\';</script>'));
  accepted(t, withCSS('/* url(/x.png) */ a::after{content:"url(/x.png)"}'));
});

test("a bundle without index.html fails", (t) => {
  const { "index.html": index, ...rest } = GOOD;
  refused(t, rest, /^index\.html: is not at the root/);
  refused(t, { ...rest, "app/index.html": index }, /^index\.html: is not at the root/);
});

test("an index.html that names no script fails", (t) => {
  const link = '<link rel="stylesheet" href="./assets/index.css">';
  refused(t, { ...GOOD, "index.html": html(link) }, /names no script/);
  refused(t, { ...GOOD, "index.html": html(`${link}<!-- ${ENTRY} --><script>let a;</script>`) }, /names no script/);
  // A browser ignores href on a script tag, and runs nothing for an empty src.
  const page = (head) => checkBundle(bundle(t, { ...GOOD, "index.html": html(head) }));
  assert.deepEqual(page('<script type="module" href="./assets/index.js"></script>'), ["index.html: names no script"]);
  assert.ok(page('<script src=" "></script>').includes("index.html: names no script"));
  assert.ok(page("<script src></script>").includes("index.html: names no script"));
});

test("a reference that begins with / fails", (t) => {
  const { "index.html": _, ...rest } = GOOD;
  refused(t, { ...rest, "index.html": html('<script src="/assets/index.js"></script>') }, /"\/assets\/index\.js" begins with \//);
  refused(t, withHead("<link rel=stylesheet HREF = '/assets/index.css'>"), /"\/assets\/index\.css" begins with \//);
  refused(t, withCSS("a{background:url(/assets/font.woff2)}"), /^assets\/index\.css: "\/assets\/font\.woff2" begins with \//);
});

test("a reference with a scheme or // fails; data: and a bare fragment pass", (t) => {
  refused(t, withHead('<link rel="icon" href="https://example.com/icon.svg">'), /has a scheme/);
  refused(t, withCSS('a{background:url("HTTP://example.com/a.png")}'), /has a scheme/);
  refused(t, withHead('<link rel="icon" href="//example.com/icon.svg">'), /begins with \//);
  refused(t, withCSS("a{background:url(//example.com/a.png)}"), /begins with \//);
  accepted(t, withHead('<link rel="icon" href="data:image/svg+xml,<svg/>"><a href="#main">Skip</a>'));
  accepted(t, withCSS("a{background:url(\"data:image/svg+xml,<svg a='(/*)'/>\");filter:url(#blur)}"));
});

test("a reference to a file that is not in the bundle fails", (t) => {
  const missing = /names a file that is not in the bundle/;
  refused(t, withHead('<link rel="icon" href="./icon.svg">'), missing);
  refused(t, withHead('<link rel="icon" href="./icon.svg?v=1#a">'), missing);
  refused(t, withCSS("a{background:url(a.png)}"), missing);
  refused(t, withCSS("a{background:url(a.svg?v=1#b)}"), missing);
  // A style sheet's references start at the style sheet, not at the root.
  refused(t, withCSS("a{background:url(assets/font.woff2)}"), missing);
  refused(t, withHead('<link rel="icon" href="./assets">'), missing);
  refused(t, withHead('<img src="">'), /names no file/);
});

test("a reference that leaves the bundle fails", (t) => {
  refused(t, withHead('<link rel="icon" href="../icon.svg">'), /leaves the bundle/);
  refused(t, withHead('<link rel="icon" href="./assets/%2e%2e/../icon.svg">'), /leaves the bundle/);
  refused(t, withCSS("a{background:url(../../a.png)}"), /leaves the bundle/);
});

test("a reference with an encoded separator or a backslash in its path fails", (t) => {
  const encoded = /has an encoded separator/;
  refused(t, withHead('<link rel="stylesheet" href="./assets%2Findex.css">'), encoded);
  refused(t, withHead('<link rel="stylesheet" href="./assets%2findex.css?v=1#a">'), encoded);
  refused(t, withCSS("a{background:url(..%2Fassets/font.woff2)}"), encoded);
  // The files exist under these names, but a browser reads a literal \ as /.
  const odd = { "assets\\a.png": "png" };
  refused(t, { ...withHead('<img src="assets%5Ca.png">'), ...odd }, encoded);
  refused(t, { ...withHead('<img src="assets%5ca.png">'), ...odd }, encoded);
  refused(t, { ...withHead('<img src="assets\\a.png">'), ...odd }, /has a backslash/);
  refused(t, { ...withHead('<img src="\\a.png">'), "\\a.png": "png" }, /has a backslash/);
  // The query and the fragment are not part of the path, and %252F is not a
  // separator but the name "%2F".
  accepted(t, withHead('<link rel="stylesheet" href="./assets/index.css?a=%2F%5C\\#%2f%5c\\">'));
  accepted(t, { ...withHead('<img src="a%252Fb.png">'), "a%2Fb.png": "png" });
});

test("an HTML reference with & in its path fails", (t) => {
  const ampersand = /has & in its path/;
  // Each file has the name that the text gives when nothing decodes it, so
  // only the & is wrong.
  for (const [ref, file] of [
    ["assets%25&#x32;Findex.js", "assets%&"],
    ["a&amp;b.png", "a&amp;b.png"],
    ["a&b.png", "a&b.png"],
    ["a.png&quest;v=1", "a.png&quest;v=1"],
    ["&#x68;ttps://host/x.js", "&"],
    ["https&colon;//host/x.js", "https&colon;/host/x.js"],
    ["&#x2f;x.js", "&"],
    ["&sol;x.js", "&sol;x.js"],
    ["data&colon;,x", "data&colon;,x"],
  ]) {
    refused(t, { ...withHead(`<img src="${ref}">`), [file]: "x" }, ampersand);
  }
});

test("a & outside the path of an HTML reference, or in a style sheet, passes", (t) => {
  accepted(t, withHead('<link rel="stylesheet" href="./assets/index.css?a=1&amp;b=2&#x23;c">'));
  accepted(t, withHead('<link rel="stylesheet" href="./assets/index.css#a&amp;b"><a href="#a&amp;b">Skip</a>'));
  accepted(t, withHead('<link rel="icon" href="data:image/svg+xml,&lt;svg/&gt;">'));
  // CSS has no character references: the & is part of the name.
  accepted(t, { ...withCSS("a{background:url(a&b.png)url('a&amp;b.png')}"), "assets/a&b.png": "x", "assets/a&amp;b.png": "x" });
});

test("a reference with a tab or a line break inside it fails", (t) => {
  const space = /has a tab or a line break inside it/;
  for (const c of ["\t", "\n", "\r"]) {
    // Each file has the name as written, so only the white space is wrong.
    for (const ref of [`a${c}b.png`, `ht${c}tps://host/x.js`, `da${c}ta:,x`, `.${c}./x.js`]) {
      refused(t, { ...withHead(`<img src="${ref}">`), [path.posix.normalize(ref)]: "x" }, space);
      refused(t, { ...withCSS(`a{background:url(${ref})}`), [path.posix.join("assets", ref)]: "x" }, space);
    }
    refused(t, withHead(`<img src="/${c}/host/x.js">`), space);
    // It is refused in every part of a reference, and in data: and # too.
    for (const ref of [`assets/index.css?a${c}b`, `assets/index.css#a${c}b`, `#a${c}b`, `data:,a${c}b`]) {
      refused(t, withHead(`<img src="${ref}">`), space);
    }
    refused(t, withCSS(`a{background:url("data:,a\\${c}b")}`), space);
  }
});

test("white space around a reference passes", (t) => {
  accepted(t, withHead('<link rel="stylesheet" href=" \t\r\n./assets/index.css\r\n\t ">'));
  accepted(t, withCSS("a{background:url(\r\n\t./font.woff2\t\r\n)url('\t./font.woff2 ')}"));
});

test("a problem is one line, also when the reference has a line break", (t) => {
  assert.deepEqual(checkBundle(bundle(t, withHead('<img src="\n/a\tb\r.png">'))), [
    'index.html: "\\n/a\\tb\\r.png" has a tab or a line break inside it',
  ]);
});

test("each of two url() values side by side is checked", (t) => {
  const missing = /"\/missing\.png" begins with \//;
  refused(t, withCSS("a{background:url(data:image/png;base64,AA==)url(/missing.png)}"), missing);
  refused(t, withCSS('a{background:url("data:image/png;base64,AA==")url(/missing.png)}'), missing);
  refused(t, withCSS("a{background:url(font.woff2)url('/missing.png')}"), missing);
});

test("a symbolic link in the bundle fails", (t) => {
  for (const [target, link] of [["index.js", "assets/link.js"], ["assets", "linked"]]) {
    const dir = bundle(t, GOOD);
    symlinkSync(target, path.join(dir, link));
    assert.deepEqual(checkBundle(dir), [`${link}: is a symbolic link`]);
  }
});

test("the command exits 0 on a good bundle, 1 on a bad one and 2 without a directory", (t) => {
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });

  const good = run(bundle(t, GOOD));
  assert.equal(good.status, 0, good.stderr);
  assert.equal(good.stderr, "");

  const bad = run(bundle(t, { ...withHead('<img src="/a.png">'), "assets/index.css": "a{background:url(b.png)}" }));
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, "");
  assert.equal(
    bad.stderr,
    'index.html: "/a.png" begins with /\nassets/index.css: "b.png" names a file that is not in the bundle\n',
  );

  const none = run();
  assert.equal(none.status, 2);
  assert.match(none.stderr, /^usage: /);
  const file = run(SCRIPT);
  assert.equal(file.status, 2);
  assert.match(file.stderr, /is not a directory/);
});
