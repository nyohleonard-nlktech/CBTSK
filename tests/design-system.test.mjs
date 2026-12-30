import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const spec = readFileSync(join(process.cwd(), "docs/design/design-system.md"), "utf8");

test("institutional visual tokens define the core semantic surfaces", () => {
  for (const token of ["--paper", "--surface", "--ink", "--forest", "--gold", "--muted", "--line", "--focus-ring"]) {
    assert.match(css, new RegExp(token + "\\s*:"));
  }
});

test("interactive controls have a visible keyboard focus indicator", () => {
  assert.match(css, /a:focus-visible[\s\S]*?button:focus-visible[\s\S]*?outline:\s*3px solid var\(--focus-ring\)/);
});

test("form controls inherit the interface type system and disabled controls are distinct", () => {
  assert.match(css, /button, input, select, textarea\s*\{\s*font:\s*inherit;/);
  assert.match(css, /button:disabled[\s\S]*?opacity:\s*\.65/);
});

test("reduced-motion preference is respected", () => {
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("design specification defines screen acceptance criteria", () => {
  assert.match(spec, /Definition of done for a screen/);
  assert.match(spec, /loading, empty, error, success and permission-denied states/i);
});
