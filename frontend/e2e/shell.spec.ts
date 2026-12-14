import { expect, test } from "@playwright/test";

import { seed } from "../src/lib/care/seed.ts";
import { setDoseStatus } from "../src/lib/care/state.ts";
import { stubBackend, TODAY } from "./stubs.ts";

const askBar = (page: import("@playwright/test").Page) => page.getByRole("textbox", { name: "Ask Porchlight" }).locator("visible=true");

test("cold start shows seed figures and makes no backend calls", async ({ page }) => {
  const { chatBodies, outside } = await stubBackend(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("0 of 6 taken today.");
  await expect(page.getByText("Day 4 home · Sat 12 Dec")).toBeVisible();
  await expect(page.getByText("2 missed this week.")).toBeVisible();
  await expect(page.getByText("One refill due Tuesday.")).toBeVisible();
  await expect(page.getByText("> Dr. Lee · Fri 18 Dec")).toBeVisible();
  await expect(page.getByText("Prep for Dr. Lee in one tap.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(chatBodies).toHaveLength(0);
  expect(outside).toEqual([]);
});

test("asking replaces Home with the answer, sends care data, and Home comes back", async ({ page }) => {
  const s = setDoseStatus(seed(TODAY), "lisinopril", TODAY, "morning", "taken", `${TODAY}T08:05:00.000Z`);
  await page.addInitScript((state) => localStorage.setItem("careloop:v1", JSON.stringify({ state, version: 1 })), s);
  const { chatBodies } = await stubBackend(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 of 6 taken today.");

  await askBar(page).fill("What's next for Dad?");
  await askBar(page).press("Enter");

  await expect(page.getByText("“What's next for Dad?”")).toBeVisible();
  await expect(page.getByText("Here is Dad's medication checklist for today.", { exact: false })).toBeVisible();
  await expect(page.getByText("Today · Dad")).toBeVisible(); // TodaySchedule rendered from the store
  // Regression: the shell's .cl-slot chip styles once leaked into TodaySchedule and pushed rows off the card.
  const card = page.locator(".cl-render .cl-card");
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);

  expect(chatBodies).toHaveLength(1);
  const body = chatBodies[0] as { careContext: { today: string; todayProgress: unknown }; model: string };
  expect(body.careContext.today).toBe(TODAY);
  expect(body.careContext.todayProgress).toEqual({ taken: 1, skipped: 0, pending: 5 });
  expect(typeof body.model).toBe("string");

  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 of 6 taken today.");
});

for (const err of [
  { status: 429, message: "Demo limit reached. Try again in a few minutes." },
  { status: 502, message: "The AI service didn't answer. Try again." },
]) {
  test(`chat error ${err.status} shows what happened and a retry`, async ({ page }) => {
    const { chatBodies } = await stubBackend(page, { chatError: err });
    await page.goto("/");
    await askBar(page).fill("What's next?");
    await askBar(page).press("Enter");
    const alert = page.getByRole("alert").filter({ hasText: "Couldn’t get an answer." });
    await expect(alert).toContainText("Couldn’t get an answer.");
    await expect(alert).toContainText(err.message);
    await expect(alert).toContainText("Nothing was changed.");
    await alert.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => chatBodies.length).toBe(2);
  });
}

const PAST = { id: "c1", title: "Move his morning pills to 9", created_at: Math.floor(new Date(`${TODAY}T09:50:00`).getTime() / 1000) };
const openHistory = (page: import("@playwright/test").Page) => page.getByRole("button", { name: "History" }).locator("visible=true").click();

test("history sheet: a past question opens its stored answer; Escape closes", async ({ page }) => {
  const { chatBodies } = await stubBackend(page, {
    threads: [PAST],
    items: {
      c1: [
        { id: "i1", type: "message", role: "user", content: "Move his morning pills to 9" },
        { id: "i2", type: "message", role: "assistant", content: 'root = Col([t])\nt = Text("Moved to 09:00 from tomorrow.")' },
      ],
    },
  });
  await page.goto("/");
  await openHistory(page);
  const sheet = page.getByRole("dialog", { name: "History" });
  await expect(sheet.getByText("Move his morning pills to 9")).toBeVisible();
  await expect(sheet.getByText("10 min ago")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  await openHistory(page);
  await sheet.getByText("Move his morning pills to 9").click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText("“Move his morning pills to 9”")).toBeVisible();
  await expect(page.getByText("Moved to 09:00 from tomorrow.")).toBeVisible();
  expect(chatBodies).toHaveLength(0); // reading history never calls the model
});

test("history list failure shows a message and Retry", async ({ page }) => {
  await stubBackend(page, { fail: { list: true } });
  await page.goto("/");
  await openHistory(page);
  await expect(page.getByRole("alert").filter({ hasText: "Couldn’t load history." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("token mint failure shows the history error, not a blank sheet", async ({ page }) => {
  await stubBackend(page, { fail: { token: true } });
  await page.goto("/");
  await openHistory(page);
  await expect(page.getByRole("alert").filter({ hasText: "Couldn’t load history." })).toBeVisible();
});

test("a past question that fails to load shows an error and never re-asks", async ({ page }) => {
  const { chatBodies } = await stubBackend(page, { threads: [PAST], fail: { items: true } });
  await page.goto("/");
  await openHistory(page);
  await page.getByRole("dialog", { name: "History" }).getByText("Move his morning pills to 9").click();
  const alert = page.getByRole("alert").filter({ hasText: "Couldn’t get an answer." });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toBeVisible();
  expect(chatBodies).toHaveLength(0);
});

test("desktop slot chain sits on one row", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1280", "mobile wraps by design");
  await stubBackend(page);
  await page.goto("/");
  await expect(page.locator(".cl-slot").first()).toBeVisible(); // evaluateAll doesn't wait for Home to mount
  const tops = await page.locator(".cl-slot").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test("history sheet shows the empty state", async ({ page }) => {
  await stubBackend(page);
  await page.goto("/");
  await page.getByRole("button", { name: "History" }).locator("visible=true").click();
  await expect(page.getByText("No questions yet.")).toBeVisible();
});

test("history sheet keeps keyboard focus inside and returns it on close", async ({ page }) => {
  await stubBackend(page, { threads: [PAST] });
  await page.goto("/");
  const opener = page.getByRole("button", { name: "History" }).locator("visible=true");
  await opener.click();
  const sheet = page.getByRole("dialog", { name: "History" });
  await expect(sheet.getByText("Move his morning pills to 9")).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await sheet.evaluate((d) => d.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
  }
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("menu: switches theme, opens History, and closes on Escape", async ({ page }) => {
  await stubBackend(page);
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Menu" });
  const openMenu = () => page.getByRole("button", { name: "Menu" }).click();

  await openMenu();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await openMenu();
  await menu.getByRole("button", { name: /theme$/ }).click();
  await expect(menu).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);
  const dark = (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark";
  await expect(page.locator("img.cl-wave").locator("visible=true")).toHaveAttribute("src", dark ? "/figma/wave-dark.svg" : "/figma/wave.svg");

  await openMenu();
  await menu.getByRole("button", { name: "History" }).click();
  await expect(page.getByRole("dialog", { name: "History" })).toBeVisible();
});

test("History is a right-side panel on desktop and a bottom sheet on mobile", async ({ page }, info) => {
  await stubBackend(page);
  await page.goto("/");
  await page.getByRole("button", { name: "History" }).locator("visible=true").click();
  const box = (await page.getByRole("dialog", { name: "History" }).boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.round(box.x + box.width)).toBe(vp.width); // flush right
  if (info.project.name === "desktop-1280") expect(box.height).toBe(vp.height);
  else expect(Math.round(box.y + box.height)).toBe(vp.height); // flush bottom
});

test("FR-42: Reset demo data asks first, then restores the seed", async ({ page }) => {
  const s = seed(TODAY);
  await page.addInitScript((state) => {
    if (!sessionStorage.getItem("seeded")) localStorage.setItem("careloop:v1", JSON.stringify({ state, version: 1 }));
    sessionStorage.setItem("seeded", "1");
  }, { ...s, settings: { ...s.settings, slots: { ...s.settings.slots, morning: "09:30" } } });
  await stubBackend(page);
  await page.goto("/");
  await expect(page.getByText("Morning · 09:30")).toBeVisible();

  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Morning · 09:30")).toBeVisible(); // Cancel keeps everything

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("Morning · 08:00")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Morning · 08:00")).toBeVisible(); // the reset is saved, not just shown
});
