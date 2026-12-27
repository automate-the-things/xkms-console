#!/usr/bin/env node
// check-bundle: fail when a built console bundle is incomplete or does not
// work under every path it is served from.
//
//   - no index.html at the root, or an index.html that names no script;
//   - a reference in index.html or in a style sheet that is not relative,
//     leaves the bundle, has a backslash or an encoded separator in its path,
//     has a tab or a line break inside it, or names a file that the bundle
//     does not have;
//   - a reference in index.html with & in its path;
//   - a symbolic link, or anything else that is neither a regular file nor a
//     directory.
//
// It reads src and href in index.html and url() in every .css file. It does
// not parse JavaScript.
//
// Usage: node scripts/check-bundle.mjs <bundle directory>

import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const INDEX = "index.html";

// listFiles walks dir and returns its regular files as sorted relative POSIX
// paths, with a problem for each entry that is neither a regular file nor a
// directory. It follows no symbolic link.
export function listFiles(dir) {
  const files = [];
  const problems = [];
  const walk = (prefix) => {
    for (const entry of readdirSync(path.join(dir, prefix), { withFileTypes: true })) {
      const rel = prefix + entry.name;
      if (entry.isDirectory()) walk(rel + "/");
      else if (entry.isFile()) files.push(rel);
      else if (entry.isSymbolicLink()) problems.push(`${rel}: is a symbolic link`);
      else problems.push(`${rel}: is neither a regular file nor a directory`);
    }
  };
  walk("");
  return { files: files.sort(), problems: problems.sort() };
}

// tagRefs returns { tag, attr, ref } for each src and href attribute of text, in
// order. Comments and the bodies of script and style elements hold no tags.
function tagRefs(text) {
  const refs = [];
  const open = /<!--(?:-?>|[\s\S]*?(?:--!?>|$))|<([a-z][^\s/>]*)/gi;
  for (let m = open.exec(text); m; m = open.exec(text)) {
    if (!m[1]) continue;
    const tag = m[1].toLowerCase();
    let end = open.lastIndex;
    const attr = /[\s/]*([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y;
    attr.lastIndex = end;
    for (let a = attr.exec(text); a; a = attr.exec(text)) {
      end = attr.lastIndex;
      const name = a[1].toLowerCase();
      if (name === "src" || name === "href") refs.push({ tag, attr: name, ref: a[2] ?? a[3] ?? a[4] ?? "" });
    }
    if (tag === "script" || tag === "style") {
      const close = new RegExp(`</${tag}(?=[\\s/>])|$`, "gi");
      close.lastIndex = end;
      close.exec(text);
      end = close.lastIndex;
    }
    open.lastIndex = end;
  }
  return refs;
}

// refsOfHTML returns the src and href values of text.
export function refsOfHTML(text) {
  return tagRefs(text).map((r) => r.ref);
}

// refsOfCSS returns the url(...) values of text. Comments and strings outside
// url() are skipped. A value that is not well formed comes back as written, so
// checkRef refuses it.
export function refsOfCSS(text) {
  const token = new RegExp(
    [
      /\/\*[\s\S]*?(?:\*\/|$)/,
      /(?<![\w-])url\(\s*(?:"([^"\\\n]*(?:\\[\s\S][^"\\\n]*)*)"\s*\)|'([^'\\\n]*(?:\\[\s\S][^'\\\n]*)*)'\s*\)|([^)]*)(?:\)|$))/,
      /"[^"\\\n]*(?:\\[\s\S][^"\\\n]*)*"/,
      /'[^'\\\n]*(?:\\[\s\S][^'\\\n]*)*'/,
    ].map((r) => r.source).join("|"),
    "gi",
  );
  const refs = [];
  for (const m of text.matchAll(token)) {
    const ref = m[1] ?? m[2] ?? m[3];
    if (ref !== undefined) refs.push(ref.trim());
  }
  return refs;
}

// checkRef returns the problem of the reference ref in the bundle file from,
// or null; files is the set of files of the bundle. html says that ref is an
// HTML attribute value, in which & can begin a character reference. Nothing is
// decoded or removed before a rule reads the text: what a browser would read
// differently is refused.
export function checkRef(from, ref, files, html = false) {
  const value = ref.trim();
  const shown = ref.replace(/[\t\n\r]/g, (c) => ({ "\t": "\\t", "\n": "\\n", "\r": "\\r" })[c]);
  const problem = (why) => `${from}: "${shown}" ${why}`;
  // A browser removes these from a URL, so this comes before data: and #.
  if (/[\t\n\r]/.test(value)) return problem("has a tab or a line break inside it");
  if (/^data:/i.test(value) || value.startsWith("#")) return null;
  if (value.startsWith("/")) return problem("begins with /");
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return problem("has a scheme");
  const raw = value.replace(/[?#][\s\S]*$/, "");
  if (html && raw.includes("&")) return problem("has & in its path");
  // A browser reads \ as / and keeps %2F and %5C inside one path segment, so
  // it does not ask for the file that the decoded path names.
  if (raw.includes("\\")) return problem("has a backslash in its path");
  if (/%(?:2f|5c)/i.test(raw)) return problem("has an encoded separator in its path");
  let target;
  try {
    target = decodeURIComponent(raw);
  } catch {
    return problem("is not a valid reference");
  }
  if (target === "") return problem("names no file");
  const joined = path.posix.join(path.posix.dirname(from), target);
  if (joined === ".." || joined.startsWith("../")) return problem("leaves the bundle");
  if (!files.has(joined)) return problem("names a file that is not in the bundle");
  return null;
}

// checkBundle returns every problem of the bundle in dir.
export function checkBundle(dir) {
  const { files, problems } = listFiles(dir);
  const known = new Set(files);
  const read = (rel) => readFileSync(path.join(dir, rel), "utf8");
  const checkRefs = (from, refs, html) => {
    for (const ref of refs) {
      const problem = checkRef(from, ref, known, html);
      if (problem) problems.push(problem);
    }
  };

  if (known.has(INDEX)) {
    const text = read(INDEX);
    const namesScript = (r) => r.tag === "script" && r.attr === "src" && r.ref.trim() !== "";
    if (!tagRefs(text).some(namesScript)) problems.push(`${INDEX}: names no script`);
    checkRefs(INDEX, refsOfHTML(text), true);
  } else {
    problems.push(`${INDEX}: is not at the root of the bundle`);
  }
  for (const f of files) if (/\.css$/i.test(f)) checkRefs(f, refsOfCSS(read(f)), false);
  return problems;
}

// realpathSync: Node resolves symbolic links in import.meta.url but not in
// argv, and a check that does not start must not look like one that passed.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir || !statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    console.error(dir ? `${dir}: is not a directory` : "usage: check-bundle.mjs <bundle directory>");
    process.exit(2);
  }
  const problems = checkBundle(dir);
  if (problems.length) {
    for (const p of problems) console.error(p);
    process.exit(1);
  }
  console.log(`bundle: ${listFiles(dir).files.length} files checked`);
}
