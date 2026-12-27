// Text colours set in app.css reach WCAG AA (4.5:1) in both themes: the state
// text variants, the label on each fill (also hovered), the outline buttons, and
// the labels, table headings, tabs and placeholders that daisyUI mutes.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const read = (rel: string): string =>
  readFileSync(decodeURIComponent(new URL(rel, import.meta.url).pathname), "utf8");
const css = read("../src/app.css");

function block(selector: string): string {
  const start = css.indexOf(selector);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
}

const root = block(":root {");

function resolve(theme: string, name: string): string {
  const own = new RegExp(`${name}:\\s*([^;]+);`).exec(theme)?.[1] ?? new RegExp(`${name}:\\s*([^;]+);`).exec(root)?.[1];
  expect(own, name).toBeDefined();
  const value = (own ?? "").trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  return ref ? resolve(theme, ref[1] ?? "") : value;
}

type Rgb = number[];
const THEMES = ["xkms-light", "xkms-dark"];
const SURFACES = ["--color-base-100", "--color-base-200", "--color-base-300"];

const toLinear = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function rgb(hex: string): Rgb {
  expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function luminance(c: Rgb): number {
  const [r, g, b] = c.map(toLinear);
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/** blend paints fg at alpha over bg. */
function blend(fg: Rgb, bg: Rgb, alpha: number): Rgb {
  return fg.map((f, i) => f * alpha + (bg[i] ?? 0) * (1 - alpha));
}

/**
 * hovered is the fill of a hovered daisyUI button: the colour mixed in oklab
 * with 7% black. Black is the oklab origin, so the mix scales the cube roots
 * of the linear channels by 0.93.
 */
function hovered(fill: Rgb): Rgb {
  return fill.map((c) => toGamma(toLinear(c) * 0.93 ** 3));
}

/** rule returns the declarations of the app.css rule with this exact selector. */
function rule(selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at + selector.length + 2, css.indexOf("}", at));
}

describe("state text contrast", () => {
  for (const name of THEMES) {
    it(`${name}: verdigris, ochre and wax text reach 4.5:1 on each base surface`, () => {
      const theme = block(`[data-theme="${name}"]`);
      for (const state of ["verdigris", "ochre", "wax"]) {
        const text = resolve(theme, `--xkms-${state}-text`);
        for (const base of SURFACES) {
          const ratio = contrast(rgb(text), rgb(resolve(theme, base)));
          expect(ratio, `${state} text on ${base}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }

  it("registers the text variants as utilities and keeps the fills", () => {
    for (const state of ["verdigris", "ochre", "wax"]) {
      expect(css).toMatch(new RegExp(`--color-${state}-text:\\s*var\\(--xkms-${state}-text\\)`));
      expect(css).toMatch(new RegExp(`--color-${state}:\\s*var\\(--xkms-${state}\\)`));
    }
  });
});

describe("label contrast on fills", () => {
  for (const name of THEMES) {
    const theme = block(`[data-theme="${name}"]`);
    const fills = [...theme.matchAll(/--color-([\w-]+)-content:/g)].map((m) => m[1] ?? "").filter((n) => n !== "base");

    it(`${name}: every fill reaches 4.5:1 with its label, at rest and hovered`, () => {
      expect(fills).toEqual(["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"]);
      for (const fill of fills) {
        const label = rgb(resolve(theme, `--color-${fill}-content`));
        const bg = rgb(resolve(theme, `--color-${fill}`));
        expect(contrast(label, bg), fill).toBeGreaterThanOrEqual(4.5);
        expect(contrast(label, hovered(bg)), `${fill} hovered`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${name}: plain, ghost and wax-text buttons reach 4.5:1 when hovered`, () => {
      const bg = hovered(rgb(resolve(theme, "--color-base-200")));
      for (const text of ["--color-base-content", "--xkms-wax-text"]) {
        expect(contrast(rgb(resolve(theme, text)), bg), text).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${name}: outline error and warning buttons reach 4.5:1 on each base surface`, () => {
      const error = /--btn-rest-fg:\s*var\((--[\w-]+)\)/.exec(rule(".btn-outline.btn-error"))?.[1] ?? "";
      // An outline button without a rule of its own takes the fill colour as its text.
      for (const text of [error, "--color-warning"]) {
        for (const base of SURFACES) {
          const ratio = contrast(rgb(resolve(theme, text)), rgb(resolve(theme, base)));
          expect(ratio, `${text} on ${base}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }

  it("a ghost button in an alert takes the alert's text colour", () => {
    expect(rule(".alert .btn-ghost")).toMatch(/--btn-rest-fg:\s*currentcolor;/i);
  });
});

describe("muted text contrast", () => {
  const MUTED = [
    ":where(.label)",
    ":where(.table > :is(thead, tfoot))",
    ':where(.tabs > .tab:not(:hover, .tab-active, [aria-selected="true"]))',
    ":where(input, textarea):where(:enabled)::placeholder",
  ];

  it("labels, table headings, unselected tabs and placeholders use the muted text strength", () => {
    for (const selector of MUTED) {
      expect(rule(selector), selector).toMatch(
        /color:\s*color-mix\(in oklab, currentcolor var\(--xkms-muted-text\), transparent\);/,
      );
    }
    expect(rule(MUTED[3] ?? "")).toMatch(/opacity:\s*1;/);
  });

  for (const name of THEMES) {
    it(`${name}: muted text reaches 4.5:1 on each base surface`, () => {
      const theme = block(`[data-theme="${name}"]`);
      const strength = /^(\d+)%$/.exec(resolve(theme, "--xkms-muted-text"))?.[1];
      const fg = rgb(resolve(theme, "--color-base-content"));
      for (const base of SURFACES) {
        const bg = rgb(resolve(theme, base));
        expect(contrast(blend(fg, bg, Number(strength) / 100), bg), base).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
