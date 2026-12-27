# Console package: engineering

> **Status: NORMATIVE** · Scope: the check of a built console bundle · Last verified: 2026-12-27
> Conflicts with this document are defects. Fix them here first.

## State

Nothing is published yet: there is no release, no OCI artifact, no signature and no provenance. What exists is the check of a built bundle. No build target and no release step runs it yet, and it has not run on a bundle built from `web/app`, which is skipped. See [standalone-build](../standalone-build/engineering.md#skips).

## Run the check

```bash
node scripts/check-bundle.mjs <bundle directory>
```

The script needs Node and no package. For the console the directory is `web/app/dist`, after a build.

| Exit status | Meaning |
|---|---|
| 0 | The bundle is accepted. The number of its files is on standard output |
| 1 | The bundle is refused. Each problem is one line on standard error |
| 2 | No directory was given, or the argument is not a directory |

## What it accepts and refuses

The bundle must work under any path it is served from, so every reference must be relative and must name a file of the bundle.

It refuses a bundle with any of these:

- no `index.html` at its root
- an `index.html` in which no `<script>` has a `src` with a value; an `href` on a `<script>` does not count
- a symbolic link, or another entry that is neither a regular file nor a directory
- a reference that:
  - begins with `/`, so also `//host/...`
  - has a scheme, such as `https:`, except `data:`
  - leaves the bundle through `..`
  - has an encoded separator in its path, `%2F` or `%5C` in any letter case: a browser asks for one path segment with that name
  - has a backslash in its path: a browser reads it as `/`. This also refuses a CSS escape in the path of a `url(...)`, which the check does not decode
  - has a tab, a line feed or a carriage return inside it, in any part and also after `data:` or `#`: a browser removes it. White space before and after the reference is allowed
  - is in `index.html` and has `&` in its path: a browser decodes a character reference such as `&#x2F;` before it resolves the URL. The check decodes none, so it also refuses a plain `&` and `&amp;` there. In a `url(...)` of a `.css` file `&` is an ordinary character
  - names a file that the bundle does not have; a directory is not a file, and an empty reference names none

A reference is a `src` or `href` value in the root `index.html`, or a `url(...)` value in a `.css` file. It is resolved from the file that holds it. The query and the fragment are cut off and percent-encoding is decoded before the file is looked up. File names are compared with their case.

The rules read the reference as it is written in the file. The path ends at the first `?` or `#` of that text, so `x.js?a=1&amp;b=2` is allowed and `&#x2F;x.js` is refused. In a problem line, a tab or a line break of the reference is shown as `\t`, `\n` or `\r`.

A `data:` reference without a tab or a line break inside it passes, and so does one that is only a fragment, such as `#main`. An `<a href>` to another site in `index.html` is refused like any other reference with a scheme.

## What it does not read

- JavaScript: a path in a script, such as an `import()` of a missing chunk or a request to `/api`, is not seen.
- HTML files other than the root `index.html`, and SVG files.
- In `index.html`: attributes other than `src` and `href`, such as `srcset`, and the content of `<style>` and `<script>` elements and `style` attributes.
- In a style sheet: a file named by a string without `url()`, such as `@import "x.css"`.

An accepted bundle is therefore not proven to work in a browser.

## Tests

`scripts/check-bundle.test.mjs` has one test for each rule and one for the command. The `lint` script of `test/integration/web` runs it, so `make lint` and the CI job `lint` do. To run it alone:

```bash
node --test scripts/check-bundle.test.mjs
```

The tests write their bundles under the temporary directory of the system and remove them.
