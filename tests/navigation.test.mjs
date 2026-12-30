import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const source = readFileSync(join(root, "src/app/menuData.ts"), "utf8");
const hrefs = [...source.matchAll(/href:\s*["']([^"']+)["']/g)].map((match) => match[1]);

function routeFile(route) {
  if (route === "/") return join(root, "src/app/page.tsx");
  return join(root, "src/app", route.replace(/^\//, ""), "page.tsx");
}

test("every internal navigation link has a matching App Router page", () => {
  assert.ok(hrefs.length > 0, "expected at least one internal navigation link");
  const missing = hrefs.filter((href) => !existsSync(routeFile(href)));
  assert.deepEqual(missing, [], `navigation points to missing routes: ${missing.join(", ")}`);
});

test("navigation does not point to the copied NBTS graduation URL", () => {
  assert.equal(hrefs.includes("/nbts-126th-graduation-ceremony"), false);
});
