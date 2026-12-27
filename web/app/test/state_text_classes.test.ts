/// <reference types="vite/client" />
// Text uses the AA text variants, not the daisyUI state or primary colours, and
// is no weaker than 70%. Tabs use a daisyUI 5 style that marks the selected tab.
import { describe, it, expect } from "vitest";

const sources = import.meta.glob("../src/**/*.{svelte,ts}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** uses lists each source line that the pattern matches. */
function uses(pattern: RegExp): string[] {
  const found: string[] = [];
  for (const [path, src] of Object.entries(sources)) {
    src.split("\n").forEach((line, i) => {
      if (pattern.test(line)) found.push(`${path}:${i + 1}`);
    });
  }
  return found;
}

describe("state text classes", () => {
  it("scans the app sources", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10);
  });

  it("uses text-verdigris-text, text-ochre-text and text-wax-text instead of text-success, text-warning and text-error", () => {
    expect(uses(/\btext-(success|warning|error)\b/)).toEqual([]);
  });

  it("uses text-verdigris-text instead of text-primary and link-primary", () => {
    expect(uses(/\b(text|link)-primary\b/)).toEqual([]);
  });

  it("keeps translucent text at 70% or more", () => {
    expect(uses(/\b(text-[a-z][\w-]*\/|opacity-)([1-6]?\d)(?!\d)/)).toEqual([]);
  });

  it("gives every tab list the underline that marks the selected tab", () => {
    const lists = uses(/class="tabs\b/);
    expect(lists.length).toBeGreaterThan(0);
    expect(uses(/class="tabs tabs-border[ "]/)).toEqual(lists);
  });
});
