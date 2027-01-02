import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { mainNavigation } from "../src/content/site.ts";
import { startingPoints } from "../src/content/programmes.ts";
import { applicationSteps, nextIncompleteStep, stepGroups } from "../src/features/applicant/steps.ts";
import { parseCsv } from "../src/lib/csv.ts";

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");

const sourceFiles = (folder) => readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name));

/** Pages can sit in route groups such as (site), which do not appear in the address. */
const pageFolders = ["src/app", "src/app/(site)", "src/app/apply/(portal)"];
const pageExists = (route) => pageFolders.some((folder) => {
  const path = folder.endsWith("(portal)") ? route.replace(/^\/apply/, "") : route;
  return existsSync(join(root, folder, path, "page.tsx"));
});

test("every link in the menu and in the code opens a real page", () => {
  const menu = mainNavigation.flatMap((item) => ("href" in item ? [item.href] : item.children.map((child) => child.href)));
  const written = sourceFiles("src").flatMap((file) => [...readFileSync(file, "utf8").matchAll(/href="(\/[^"#?]*)/g)].map((match) => match[1]));
  const missing = [...new Set([...menu, ...written])].filter((route) => !pageExists(route));
  assert.deepEqual(missing, []);
});

test("every photo in the content exists", () => {
  const photos = [...read("src/content/photos.ts").matchAll(/src: "(\/photos\/[^"]+)"/g)].map((match) => match[1]);
  assert.ok(photos.length > 0);
  for (const photo of photos) assert.ok(existsSync(join(root, "public", photo)), photo);
});

test("the programme finder leads only to programmes with published requirements", () => {
  const admissions = read("src/content/admissions.ts");
  for (const { programme } of startingPoints) assert.match(admissions, new RegExp(`id: "${programme}"`));
});

test("each application section appears in exactly one group, in the same order", () => {
  assert.deepEqual(stepGroups.flatMap((group) => group.steps), applicationSteps.map((step) => step.key));
});

test("the next section is the first unfinished one after the current one, and never the exam", () => {
  const done = (...keys) => (key) => keys.includes(key);
  assert.equal(nextIncompleteStep(null, done()), "pick_course");
  assert.equal(nextIncompleteStep("education", done("pick_course")), "personal_information");
  assert.equal(nextIncompleteStep("payment", done("education")), "pick_course");
  const everything = applicationSteps.map((step) => step.key).filter((key) => key !== "entrance_exam");
  assert.equal(nextIncompleteStep(null, done(...everything)), null);
});

test("CSV files with quotes, commas and line breaks are read correctly", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\n'), [["a", "b"], ['x, "y"', "1\n2"]]);
  assert.throws(() => parseCsv('"open'), /not closed/);
});

test("text colours keep at least 4.5:1 contrast on their backgrounds", () => {
  const css = read("src/app/globals.css");
  const token = (name) => css.match(new RegExp(`--color-${name}: (#[0-9a-f]{6})`))[1];
  const luminance = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const pairs = [
    ["ink", "white"], ["muted", "white"], ["muted", "wash"], ["muted", "crest-tint"], ["crest", "crest-tint"], ["white", "crest"],
    ["gold", "crest-deep"], ["crest-deep", "gold"], ["gold-ink", "gold-tint"], ["success", "success-tint"], ["danger", "danger-tint"],
  ];
  for (const [text, background] of pairs) {
    const [light, dark] = [luminance(token(text)), luminance(token(background))].sort((a, b) => b - a);
    assert.ok((light + 0.05) / (dark + 0.05) >= 4.5, `${text} on ${background}`);
  }
});

test("averages follow the credits, and points appear only with a grading scale", async () => {
  const { groupBySemester } = await import("../src/lib/results.ts");
  const course = (term, credits, mark, points = null) => ({ academic_year: "2026/2027", term, credits, mark, points });
  const [first, second] = groupBySemester([course("1", 3, 80), course("1", 1, 40), course("2", null, 50, 2)]);
  assert.deepEqual(first.averages, { mark: 70, points: null, credits: 4 });
  assert.deepEqual(second.averages, { mark: 50, points: 2, credits: 1 });
});

test("a transcript starts with the oldest year", async () => {
  const { groupBySemester, oldestYearFirst } = await import("../src/lib/results.ts");
  const course = (academic_year, term) => ({ academic_year, term, credits: 3, mark: 60, points: null });
  const semesters = oldestYearFirst(groupBySemester([course("2026/2027", "1"), course("2025/2026", "1"), course("2025/2026", "2")]));
  assert.deepEqual(semesters.map((semester) => semester.key), ["2025/2026 1", "2025/2026 2", "2026/2027 1"]);
});

test("weeks start on Monday at midnight in Cameroon", async () => {
  const { startOfWeek, cameroonDate } = await import("../src/lib/week.ts");
  assert.equal(startOfWeek(new Date("2027-02-28T23:30:00Z")).toISOString(), "2027-02-28T23:00:00.000Z");
  assert.equal(startOfWeek(new Date("2027-02-28T22:30:00Z")).toISOString(), "2027-02-21T23:00:00.000Z");
  assert.equal(cameroonDate("2027-03-01T23:30:00Z"), "2027-03-02");
});

test("everyone lands on the right page after signing in", async () => {
  const { homeFor } = await import("../src/features/session/home.ts");
  assert.equal(homeFor(["applicant"]), "/apply/dashboard");
  assert.equal(homeFor(["applicant", "student"]), "/student");
  assert.equal(homeFor(["lecturer"]), "/teach");
  assert.equal(homeFor(["lecturer", "registrar"]), "/admin/applications");
});
