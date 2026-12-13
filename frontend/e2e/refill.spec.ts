import { expect, test, type Page } from "@playwright/test";

import { seed } from "../src/lib/care/seed.ts";
import { stubBackend, TODAY } from "./stubs.ts";

const meds = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("careloop:v1") ?? "{}").state.meds as { id: string; refillStatus: string; lastFilledOn: string }[]);

async function openRefills(page: Page) {
  await stubBackend(page, { answers: ["refill-alert"] });
  await page.goto("/");
  const ask = page.getByRole("textbox", { name: "Ask CareLoop" }).locator("visible=true");
  await ask.fill("Any refills coming up?");
  await ask.press("Enter");
  await expect(page.getByRole("region", { name: "Refills" })).toBeVisible({ timeout: 20_000 });
}

const card = (page: Page, name: string) => page.getByRole("article", { name: `${name} refill` });

test("seed: Lisinopril is due Tuesday; Mark ordered, then Picked up", async ({ page }) => {
  await openRefills(page);
  await expect(page.getByRole("heading", { name: "One refill due Tuesday." })).toBeVisible();
  await expect(page.getByText("4 more are fine for now.")).toBeVisible();
  await expect(card(page, "Lisinopril")).toContainText("3days left · runs out Tue 15 Dec");
  await expect(card(page, "Metformin")).toContainText("Ordered");
  await expect(card(page, "Atorvastatin")).toContainText("19 days");

  await card(page, "Lisinopril").getByRole("button", { name: "Mark ordered" }).click();
  await expect(page.getByRole("heading", { name: "No refills due." })).toBeVisible();
  await expect(card(page, "Lisinopril")).toContainText("ordered Sat");
  expect((await meds(page)).find((m) => m.id === "lisinopril")?.refillStatus).toBe("ordered");

  await card(page, "Lisinopril").getByRole("button", { name: "Picked up" }).click();
  await expect(card(page, "Lisinopril")).toContainText("✓ Picked up · 30 days left");
  const l = (await meds(page)).find((m) => m.id === "lisinopril");
  expect([l?.refillStatus, l?.lastFilledOn]).toEqual(["none", TODAY]);
});

test("Picked up straight from the due card clears the alert", async ({ page }) => {
  await openRefills(page);
  await card(page, "Lisinopril").getByRole("button", { name: "Picked up" }).click();
  await expect(page.getByRole("heading", { name: "No refills due." })).toBeVisible();
  await expect(card(page, "Lisinopril")).toContainText("✓ Picked up · 30 days left");
  await expect(page.getByRole("button", { name: "Mark ordered" })).toHaveCount(0);
});

test("empty: with nothing tracked it says so and shows no cards", async ({ page }) => {
  const s = { ...seed(TODAY), meds: [] };
  await page.addInitScript((state) => localStorage.setItem("careloop:v1", JSON.stringify({ state, version: 1 })), s);
  await openRefills(page);
  await expect(page.getByRole("heading", { name: "No refills due." })).toBeVisible();
  await expect(page.getByText("Nothing runs out in the next 3 days.")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("fits the screen without sideways scrolling", async ({ page }) => {
  await openRefills(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
