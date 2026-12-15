import { expect, test, type Page } from "@playwright/test";

import { SAMPLE_EXTRACT } from "../src/lib/care/fixtures.ts";
import { SAMPLE_DISCHARGE_TEXT } from "../src/lib/care/sample-discharge.ts";
import { seed } from "../src/lib/care/seed.ts";
import { createDischargeDraft, decideLine } from "../src/lib/care/state.ts";
import { stubBackend, TODAY } from "./stubs.ts";

const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("careloop:v1") ?? "{}").state as { discharges: { status: string }[]; meds: { id: string; name: string; active: boolean }[] });

/** Opens the review through the starter, as a caregiver would; the chat stub answers with DischargeReview. */
async function openReview(page: Page, url = "/") {
  await page.goto(url);
  const ask = page.getByRole("textbox", { name: "Ask Porchlight" }).locator("visible=true");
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
  await expect(page.getByText("+ 2 kept as before")).toBeVisible();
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
    await expect(page.getByRole("heading", { name: "The sheet wasn’t checked." })).toBeVisible();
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

test("Cancel while reading stops the request and shows the intake, not an error", async ({ page }) => {
  await stubBackend(page, { answers: ["discharge-review"], extractDelayMs: 3000 });
  await openReview(page);
  await page.getByRole("button", { name: "Load sample discharge" }).click();
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.getByRole("heading", { name: "Reading the sheet…" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Check the discharge sheet." })).toBeVisible();
  await page.waitForTimeout(3500); // past the stub's answer
  await expect(page.getByRole("heading", { name: "Check the discharge sheet." })).toBeVisible();
  expect((await stored(page))?.discharges ?? []).toHaveLength(0);
});

// §3.3: a stored answer re-renders from the store, so decisions survive a reload.
const PAST = { id: "c2", title: "Here are Dad's discharge papers", created_at: Math.floor(new Date(`${TODAY}T09:00:00`).getTime() / 1000) };
const pastAnswer = (code: string) => ({
  c2: [
    { id: "i1", type: "message", role: "user", content: PAST.title },
    { id: "i2", type: "message", role: "assistant", content: `root = Col([r])\nr = ${code}` },
  ],
});

test("a stored review keeps its decisions after a reload; an unknown id says so", async ({ page }) => {
  let s = createDischargeDraft(seed(TODAY), "text", SAMPLE_DISCHARGE_TEXT, SAMPLE_EXTRACT, "d1", `${TODAY}T09:00:00Z`);
  const lis = s.discharges[0].lines.find((l) => l.name === "Lisinopril")!;
  s = decideLine(s, "d1", lis.id, "confirmed");
  await page.addInitScript((state) => localStorage.setItem("careloop:v1", JSON.stringify({ state, version: 1 })), s);

  await stubBackend(page, { threads: [PAST], items: pastAnswer("DischargeReview()") });
  await page.goto("/");
  await page.getByRole("button", { name: "History" }).locator("visible=true").click();
  await page.getByRole("dialog", { name: "History" }).getByText(PAST.title).click();
  await expect(page.getByRole("heading", { name: "7 lines to check." })).toBeVisible({ timeout: 20_000 });
  await expect(line(page, "Lisinopril").getByText("✓ Confirmed")).toBeVisible();
  await expect(page.getByText("3 of 7 decided · 4 still to decide")).toBeVisible();
});

test("a stored review whose id isn't on this device shows the intake with a note", async ({ page }) => {
  await stubBackend(page, { threads: [PAST], items: pastAnswer('DischargeReview("gone")') });
  await page.goto("/");
  await page.getByRole("button", { name: "History" }).locator("visible=true").click();
  await page.getByRole("dialog", { name: "History" }).getByText(PAST.title).click();
  await expect(page.getByRole("heading", { name: "Check the discharge sheet." })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("That review isn’t on this device.")).toBeVisible();
});

test("photo: shrunk to 1600 px, sent as JPEG, shown beside the lines, gone after a reload", async ({ page }) => {
  const { extractBodies } = await stubBackend(page, { answers: ["discharge-review"] });
  await openReview(page);
  const png = await page.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 3000, height: 2000 });
    c.getContext("2d")!.fillRect(0, 0, 3000, 2000);
    return c.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Discharge sheet photo").setInputFiles({ name: "sheet.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });

  await expect(page.getByRole("heading", { name: "7 lines to check." })).toBeVisible();
  const body = extractBodies[0] as { kind: string; mimeType: string; imageDataUrl: string };
  expect([body.kind, body.mimeType]).toEqual(["image", "image/jpeg"]);
  const size = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  }, body.imageDataUrl);
  expect(size).toEqual([1600, 1067]);
  await expect(page.getByRole("img", { name: "Photo of the discharge sheet" })).toBeVisible();

  // Photos live in memory only (FR-8): the lines survive a reload, the photo doesn't.
  const s = await stored(page);
  expect(JSON.stringify(s)).not.toContain("data:image");
});

test("photo: after a reload the lines are kept and a note says the photo isn't", async ({ page }) => {
  const s = createDischargeDraft(seed(TODAY), "photo", null, SAMPLE_EXTRACT, "d1", `${TODAY}T09:00:00Z`);
  await page.addInitScript((state) => localStorage.setItem("careloop:v1", JSON.stringify({ state, version: 1 })), s);
  await stubBackend(page, { threads: [PAST], items: pastAnswer("DischargeReview()") });
  await page.goto("/");
  await page.getByRole("button", { name: "History" }).locator("visible=true").click();
  await page.getByRole("dialog", { name: "History" }).getByText(PAST.title).click();
  await expect(page.getByRole("heading", { name: "7 lines to check." })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("The photo isn’t kept after a reload. The lines are saved.")).toBeVisible();
});

test("photo: a file that isn't JPEG, PNG or WebP is refused before upload", async ({ page }) => {
  const { extractBodies } = await stubBackend(page, { answers: ["discharge-review"] });
  await openReview(page);
  await page.getByLabel("Discharge sheet photo").setInputFiles({ name: "sheet.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
  await expect(page.getByText("Use a JPEG, PNG or WebP photo.")).toBeVisible();
  expect(extractBodies).toHaveLength(0);
});
