// Tests written by Junie.
import { expect, test } from "@playwright/test";

test("a source error warns and the virtual lane flow remains usable", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await page.route("**/api/source", (route) => route.fulfill({
    status: 500,
    contentType: "application/json",
    body: JSON.stringify({ error: "Cannot read example folder" }),
  }));

  await page.goto("/");
  const notice = page.getByTestId("source-fallback");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("Real data could not be read");
  await expect(notice).toContainText("virtual demo data");
  await expect(notice).not.toContainText("Cannot read example folder");
  await expect.poll(() => warnings.some((warning) => warning.includes("500") && warning.includes("Cannot read example folder"))).toBe(true);
  await expect(page.getByRole("banner").getByText("Virtual data", { exact: true })).toBeVisible();

  await expect(page.getByRole("heading", { level: 1, name: "Which lane does their jungler visit most?" })).toBeVisible();
  const top = page.getByRole("region", { name: "Top", exact: true });
  await expect(top.getByTestId("lane-pressure")).toContainText("Jungler pressure 3 / 6 games");
  const eightMinutes = page.getByRole("button", { name: "First 8 min", exact: true });
  await eightMinutes.click();
  await expect(eightMinutes).toHaveAttribute("aria-pressed", "true");
  await expect(top.getByTestId("lane-pressure")).toContainText("Jungler pressure 2 / 7 games");
  await top.getByRole("button", { name: "Review Top draft →" }).click();
  await expect(page.getByTestId("board")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Top slot?");
  await page.getByTestId("confirm-pick").click();
  await expect(page.locator('.pick-row[data-side="ours"][data-position="top"]')).toHaveAttribute("data-status", "confirmed");
});

test("an intended fixture source has no fallback notice or warning", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await page.route("**/api/source", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ kind: "fixture" }),
  }));

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Which lane does their jungler visit most?" })).toBeVisible();
  await expect(page.getByRole("banner").getByText("Virtual data", { exact: true })).toBeVisible();
  await expect(page.getByTestId("source-fallback")).toHaveCount(0);
  expect(warnings).toEqual([]);
});
