import { expect, test, type Page } from "@playwright/test";

import { SAMPLE_DISCHARGE_TEXT } from "../src/lib/care/sample-discharge.ts";
import { stubBackend } from "./stubs.ts";

const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("careloop:v1") ?? "{}").state as { discharges: { status: string }[]; meds: { id: string; name: string; active: boolean }[] });

/** Opens the review through the starter, as a caregiver would; the chat stub answers with DischargeReview. */
async function openReview(page: Page, url = "/") {
  await page.goto(url);
  const ask = page.getByRole("textbox", { name: "Ask CareLoop" }).locator("visible=true");
  await ask.fill("Here are Dad's discharge papers");
  await ask.press("Enter");
  // First use compiles the component on the dev server, which can take longer than the default 5 s.
  await expect(page.getByRole("heading", { name: "Check the discharge sheet." })).toBeVisible({ timeout: 20_000 });
}

const line = (page: Page, name: string) => page.locator("article.cl-dr-line").filter({ hasText: name });

test("sample sheet: review every line, apply, then see today's schedule", async ({ page }) => {
  const { chatBodies, extractBodies } = await stubBackend(page, { answers: ["discharge-review", "today-schedule"] });
  await openReview(page);

  const checkIt = page.getByRole("button", { name: "Check it" });
  await expect(checkIt).toBeDisabled();
  await page.getByRole("button", { name: "Load sample discharge" }).click();
  await checkIt.click();

  await expect(page.getByRole("heading", { name: "7 lines to check." })).toBeVisible();
  await expect(page.getByText("2 need the pharmacist.")).toBeVisible();
  await expect(page.getByText("Sample data", { exact: true })).toBeVisible();
  expect(extractBodies).toEqual([{ kind: "text", text: SAMPLE_DISCHARGE_TEXT }]);

  const apply = page.getByRole("button", { name: "Apply changes" });
  await expect(page.getByText("2 of 7 decided · 5 still to decide")).toBeVisible(); // the 2 SAME lines
  await expect(apply).toBeDisabled();

  // NEW: Confirm waits for a time, because code never guesses one.
  const furo = line(page, "Furosemide");
  await expect(furo.getByRole("button", { name: "Confirm" })).toBeDisabled();
  await furo.getByRole("button", { name: /Morning/ }).click();
  await furo.getByRole("button", { name: "Confirm" }).click();
  await expect(furo.getByText("✓ Confirmed")).toBeVisible();

  await expect(line(page, "Lisinopril")).toContainText("5 mg → 10 mg");
  await line(page, "Lisinopril").getByRole("button", { name: "Confirm" }).click();
  await line(page, "Ibuprofen").getByRole("button", { name: "Confirm" }).click();
  await expect(line(page, "Omeprazole")).toContainText("Ask the pharmacist: which time is right?");
  await line(page, "Omeprazole").getByRole("button", { name: "Keep" }).click();
  await expect(line(page, "Aspirin")).toContainText("Ask the pharmacist: keep or stop?");
  await line(page, "Aspirin").getByRole("button", { name: "Keep" }).click();

  // Undo puts a line back to pending.
  await line(page, "Aspirin").getByRole("button", { name: "Undo Aspirin" }).click();
  await expect(apply).toBeDisabled();
  await line(page, "Aspirin").getByRole("button", { name: "Keep" }).click();

  await expect(page.getByText("7 of 7 decided")).toBeVisible();
  await apply.click();

  await expect(page.getByRole("heading", { name: "Discharge applied." })).toBeVisible();
  // Furosemide added, Lisinopril changed; Ibuprofen wasn't on Dad's list, so stopping it changes nothing.
  await expect(page.getByText("2 changes saved to Dad’s list.")).toBeVisible();
  await expect(page.getByText("+ 2 kept after asking the pharmacist")).toBeVisible();
  const s = await stored(page);
  expect(s.discharges.map((d) => d.status)).toEqual(["applied"]);
  expect(s.meds.filter((m) => m.active).map((m) => m.name)).toContain("Furosemide");

  await page.getByRole("button", { name: "See today’s schedule" }).click();
  await expect.poll(() => chatBodies.length).toBe(2);
  await expect(page.getByText("Today · Dad")).toBeVisible();
  await expect(page.locator(".cl-render").getByText("Furosemide")).toBeVisible();
});

for (const scenario of ["tooLarge", "nothingFound", "gateway"] as const) {
  test(`extract error (${scenario}) shows the message, retries the same text, saves nothing`, async ({ page }) => {
    const { extractBodies } = await stubBackend(page, { answers: ["discharge-review"], extract: [scenario] });
    await openReview(page);
    await page.getByRole("button", { name: "Load sample discharge" }).click();
    await page.getByRole("button", { name: "Check it" }).click();

    const alert = page.getByRole("alert").filter({ has: page.getByRole("button", { name: "Retry" }) });
    await expect(page.getByRole("heading", { name: "Couldn’t read the sheet." })).toBeVisible();
    await expect(page.getByText("Nothing was changed.")).toBeVisible();
    const { EXTRACT_SCENARIOS } = await import("../src/lib/care/fixtures.ts");
    await expect(alert).toContainText(EXTRACT_SCENARIOS[scenario].body.error.message);
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect.poll(() => extractBodies.length).toBe(2);
    expect(extractBodies[1]).toEqual(extractBodies[0]);
    // Nothing was written: the key may not exist at all yet.
    expect((await stored(page))?.discharges ?? []).toHaveLength(0);
  });
}

test("an unreadable line must be edited before it can be confirmed", async ({ page }) => {
  await stubBackend(page, { answers: ["discharge-review"], extract: ["illegible"] });
  await openReview(page);
  await page.getByRole("button", { name: "Load sample discharge" }).click();
  await page.getByRole("button", { name: "Check it" }).click();

  await expect(page.getByText("Line 8 is blurred")).toBeVisible();
  const ator = line(page, "Atorvastatin");
  await expect(ator).toContainText("? Check");
  await expect(ator.getByRole("button", { name: "Confirm" })).toHaveCount(0);
  await ator.getByRole("button", { name: "Edit" }).click();
  await ator.getByLabel("Strength").fill("40 mg");
  await ator.getByRole("button", { name: "Save" }).click();
  await expect(ator).not.toContainText("? Check");
  await ator.getByRole("button", { name: "Confirm" }).click();
  await expect(ator.getByText("✓ Confirmed")).toBeVisible();
});

test("review fits the screen and the apply bar stays in view", async ({ page }) => {
  await stubBackend(page, { answers: ["discharge-review"] });
  await openReview(page);
  await page.getByRole("button", { name: "Load sample discharge" }).click();
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.getByRole("heading", { name: "7 lines to check." })).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await line(page, "Furosemide").scrollIntoViewIfNeeded();
  const applyBtn = page.getByRole("button", { name: "Apply changes" });
  await expect(applyBtn).toBeInViewport();
  // In view is not enough: nothing (like the ask dock) may sit on top of it.
  expect(await applyBtn.evaluate((b) => {
    const r = b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  })).toBe(true);
});

test("dev mock switch answers from the contract mocks without calling the route", async ({ page }) => {
  const { extractBodies } = await stubBackend(page, { answers: ["discharge-review"] });
  await openReview(page, "/?mock=nothingFound");
  await page.getByRole("button", { name: "Load sample discharge" }).click();
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.getByText("No medications found. Try a clearer photo or paste the text.")).toBeVisible();
  expect(extractBodies).toHaveLength(0);
});
