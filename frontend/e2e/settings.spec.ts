import { expect, test, type Page } from "@playwright/test";

import { seed } from "../src/lib/care/seed.ts";
import { stubBackend, TODAY } from "./stubs.ts";

type Answer = "settings-morning" | "settings-invalid" | "settings-empty" | "settings-lead" | "settings-same";
const settings = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("careloop:v1") ?? "{}").state?.settings as { refillLeadDays: number; slots: Record<string, string> } | undefined);

async function ask(page: Page, answer: Answer, text = "Move his morning pills to 9") {
  await stubBackend(page, { answers: [answer] });
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask Porchlight" }).locator("visible=true");
  await box.fill(text);
  await box.press("Enter");
  await expect(page.getByRole("region", { name: "Care settings" })).toBeVisible({ timeout: 20_000 });
}

test("FR-20: morning to 09:00 shows current → proposed and the doses that move; Apply saves it", async ({ page }) => {
  await ask(page, "settings-morning");
  await expect(page.getByRole("heading", { name: "Move morning to 09:00?" })).toBeVisible();
  await expect(page.getByText("3 doses would move. Nothing changes until you apply.")).toBeVisible();
  await expect(page.getByText("“Dad wakes at 9 now”")).toBeVisible();
  await expect(page.getByText("08:00 → 09:00")).toHaveCount(3);
  expect((await settings(page))?.slots.morning ?? "08:00").toBe("08:00"); // nothing changes before Apply

  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("heading", { name: "Morning is now 09:00." })).toBeVisible();
  await expect(page.getByText("3 doses moved. Today’s schedule is updated.")).toBeVisible();
  expect((await settings(page))?.slots.morning).toBe("09:00");
});

test("a proposed value that's already set isn't shown as a change", async ({ page }) => {
  await ask(page, "settings-same");
  await expect(page.getByRole("heading", { name: "Move morning to 09:00?" })).toBeVisible();
  await expect(page.getByText("3 doses would move.", { exact: false })).toBeVisible();
  await expect(page.getByText("12:00 → 12:00")).toHaveCount(0);
});

test("FR-21: Cancel throws the proposal away", async ({ page }) => {
  await ask(page, "settings-morning");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Change cancelled." })).toBeVisible();
  expect((await settings(page))?.slots.morning ?? "08:00").toBe("08:00");
});

test("FR-21: 25:00 is rejected and can't be applied", async ({ page }) => {
  await ask(page, "settings-invalid");
  await expect(page.getByRole("alert").filter({ hasText: "Couldn’t prepare that change." })).toContainText("“25:00” isn’t a valid time");
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
});

test("no proposal: shows the current settings with nothing to apply", async ({ page }) => {
  await ask(page, "settings-empty", "Show Dad's care settings");
  await expect(page.getByRole("heading", { name: "Care settings." })).toBeVisible();
  await expect(page.getByRole("region", { name: "Care settings" })).toContainText("Morning08:00");
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
});

test("refill warning: 7 days, no doses move", async ({ page }) => {
  await ask(page, "settings-lead", "Warn me a week before refills run out");
  await expect(page.getByRole("heading", { name: "Warn 7 days before refills run out?" })).toBeVisible();
  await expect(page.getByText("Doses that move", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Refill warnings now start 7 days ahead.")).toBeVisible();
  expect((await settings(page))?.refillLeadDays).toBe(7);
});

// Contract §3.4: an old card never offers a live Apply.
const PAST = { id: "c3", title: "Move his morning pills to 9", created_at: Math.floor(new Date(`${TODAY}T09:00:00`).getTime() / 1000) };
const pastAnswer = { c3: [
  { id: "i1", type: "message", role: "user", content: PAST.title },
  { id: "i2", type: "message", role: "assistant", content: 'root = Col([r])\nr = CareSettings(null, "09:00")' },
] };

async function openFromHistory(page: Page, morning: string, answers?: NonNullable<Parameters<typeof stubBackend>[1]>["answers"]) {
  const s = seed(TODAY);
  await page.addInitScript((state) => localStorage.setItem("careloop:v1", JSON.stringify({ state, version: 1 })), { ...s, settings: { ...s.settings, slots: { ...s.settings.slots, morning } } });
  const stub = await stubBackend(page, { threads: [PAST], items: pastAnswer, answers });
  await page.goto("/");
  await page.getByRole("button", { name: "History" }).locator("visible=true").click();
  await page.getByRole("dialog", { name: "History" }).getByText(PAST.title).click();
  await expect(page.getByRole("region", { name: "Care settings" })).toBeVisible({ timeout: 20_000 });
  return stub;
}

test("from History, already applied: says Applied, no Apply", async ({ page }) => {
  await openFromHistory(page, "09:00");
  await expect(page.getByRole("heading", { name: "Morning is 09:00." })).toBeVisible();
  await expect(page.getByText("Applied", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
});

test("from History, settings differ: Out of date, no Apply", async ({ page }) => {
  await openFromHistory(page, "08:30");
  await expect(page.getByText("Out of date")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask again" })).toBeVisible();
});

test("from History, Ask again sends a fresh question and the new card can be applied", async ({ page }) => {
  const { chatBodies } = await openFromHistory(page, "08:30", ["settings-morning"]);
  await page.getByRole("button", { name: "Ask again" }).click();
  await expect(page.getByText("“Please move morning to 09:00.”")).toBeVisible();
  await expect.poll(() => chatBodies.length).toBe(1);
  await expect(page.getByRole("button", { name: "Apply" })).toBeVisible(); // a fresh answer, not from History
});
