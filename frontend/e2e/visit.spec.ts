import { expect, test, type Page } from "@playwright/test";

import { SAMPLE_EXTRACT } from "../src/lib/care/fixtures.ts";
import { SAMPLE_DISCHARGE_TEXT } from "../src/lib/care/sample-discharge.ts";
import { seed } from "../src/lib/care/seed.ts";
import { applyDischarge, createDischargeDraft, decideLine } from "../src/lib/care/state.ts";
import { stubBackend, TODAY } from "./stubs.ts";

/** The sample sheet applied the way a caregiver would: confirm what's clear, keep what needs the pharmacist. */
function applied() {
  let s = createDischargeDraft(seed(TODAY), "text", SAMPLE_DISCHARGE_TEXT, SAMPLE_EXTRACT, "d1", `${TODAY}T09:00:00Z`);
  for (const l of s.discharges[0].lines.filter((l) => l.decision === "pending")) {
    if (l.check || l.label === "NOT_MENTIONED") s = decideLine(s, "d1", l.id, "keep");
    // A line with no time yet gets one, as "Give it at" does in the review.
    else s = decideLine(s, "d1", l.id, "confirmed", l.label === "STOPPED" || l.slots.length ? undefined : { name: l.name!, strengthText: l.strengthText, instructionsText: l.instructionsText, slots: ["morning"] });
  }
  return applyDischarge(s, "d1", TODAY, `${TODAY}T09:05:00Z`);
}

async function openBrief(page: Page, state: unknown) {
  await page.addInitScript((st) => localStorage.setItem("careloop:v1", JSON.stringify({ state: st, version: 1 })), state);
  await stubBackend(page, { answers: ["visit-brief"] });
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask Porchlight" }).locator("visible=true");
  await box.fill("Prep me for Dr. Lee on Friday");
  await box.press("Enter");
  await expect(page.getByRole("region", { name: "Visit brief" })).toBeVisible({ timeout: 20_000 });
}

const sheet = (page: Page) => page.getByRole("article", { name: "Brief" });

test("FR-30: changes, missed doses and questions all come from the store", async ({ page }) => {
  await openBrief(page, applied());
  await expect(page.getByRole("heading", { name: "Ready for Dr. Lee." })).toBeVisible();
  await expect(page.getByText("5 changes, 2 missed, 2 questions.")).toBeVisible();

  await expect(sheet(page)).toContainText("Visit brief · Dr. Lee follow-up, Fri");
  await expect(sheet(page)).toContainText("for Dad · since discharge Sat 12 Dec");
  await expect(sheet(page).getByRole("listitem").filter({ hasText: "Furosemide" })).toContainText("New");
  await expect(sheet(page)).toContainText("Omeprazole 20 mg, kept as before");
  await expect(sheet(page)).toContainText("Aspirin 81 mg, kept as before");
  await expect(sheet(page)).not.toContainText("Metformin 500 mg"); // SAME lines aren't changes

  const rows = sheet(page).locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Wed 9 DecMetformin · eveningskipped, felt sick");
  await expect(sheet(page)).toContainText("16 of 18 doses taken (89%).");
  await expect(sheet(page)).toContainText("☐Is 10 mg Lisinopril the long-term dose?");
});

test("FR-31: Copy puts every section on the clipboard as plain text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openBrief(page, applied());
  await page.getByRole("button", { name: "Copy text" }).click();
  await expect(page.getByText("✓ Copied to clipboard.", { exact: false })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  for (const part of ["Visit brief · Dr. Lee follow-up, Fri", "1. Changes since discharge", "- New: Furosemide", "2. Missed doses, last 7 days", "felt sick", "3. Questions for Dr. Lee", "- [ ] Is 10 mg Lisinopril", "not medical advice"]) {
    expect(text).toContain(part);
  }
});

test("FR-31: Print calls window.print and the print view shows only the sheet", async ({ page }) => {
  await openBrief(page, applied());
  await page.evaluate(() => { (window as unknown as { printed: number }).printed = 0; window.print = () => { (window as unknown as { printed: number }).printed++; }; });
  await page.getByRole("button", { name: "Print" }).click();
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);

  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Ask Porchlight" }).first()).toBeHidden();
  await expect(sheet(page)).toBeVisible();
});

test("empty: before any discharge is applied it says so and offers the review", async ({ page }) => {
  await openBrief(page, seed(TODAY));
  await expect(page.getByRole("heading", { name: "Nothing to brief yet." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check a discharge sheet" })).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
});

test("fits the screen without sideways scrolling", async ({ page }) => {
  await openBrief(page, applied());
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("dark theme: the sheet's logo outline follows the text colour, and the whole logo prints black", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openBrief(page, applied());
  const outline = sheet(page).locator(".cl-logo g");
  const text = await sheet(page).locator(".cl-vb-h").evaluate((el) => getComputedStyle(el).color);
  await expect(outline).toHaveCSS("stroke", text); // light on the dark card, not the old dark-on-dark
  await page.emulateMedia({ media: "print" });
  await expect(outline).toHaveCSS("stroke", "rgb(0, 0, 0)");
  // Black ink only: the mint glow and rays print black too.
  await expect(sheet(page).locator(".cl-logo circle")).toHaveCSS("fill", "rgb(0, 0, 0)");
  await expect(sheet(page).locator(".cl-logo > path")).toHaveCSS("stroke", "rgb(0, 0, 0)");
});
