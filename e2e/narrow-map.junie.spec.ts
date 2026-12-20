// Written by Junie.
import { expect, test } from "@playwright/test";

test("a narrow map shows the jungler's name and the highlighted player's name inside the map", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  if ((await page.locator("html").getAttribute("lang")) !== "en") await page.locator(".locale-switch").click();
  await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
  await page.locator('.tile[data-champion="Lulu"]').click();
  await page.getByTestId("open-scene").click();
  await expect(page.getByTestId("moment")).toBeVisible();
  await page.locator('.event[data-time="258"]').click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await page.mouse.move(0, 0);

  const map = page.getByTestId("match-map");
  const markers = map.locator(".marker");
  await expect(markers).toHaveCount(5);
  expect((await map.boundingBox())!.width).toBeLessThan(480);
  await expect(map.locator(".marker.hl")).toHaveCount(0);
  await expect(map.locator(".marker.jungler > b")).toBeVisible();
  await expect(map.locator(".marker:not(.jungler) > b:visible")).toHaveCount(0);

  const chip = page.locator('.roster-chip:not(.jungler)[data-observed="true"]').first();
  const key = await chip.getAttribute("data-key");
  expect(key).not.toBeNull();
  await chip.hover();
  const marker = map.locator(".marker.hl");
  await expect(marker).toHaveAttribute("data-key", key!);
  const label = marker.locator("b");
  await expect(label).toBeVisible();
  const mapBox = (await map.boundingBox())!;
  const labelBox = (await label.boundingBox())!;
  expect(labelBox.x).toBeGreaterThanOrEqual(mapBox.x);
  expect(labelBox.y).toBeGreaterThanOrEqual(mapBox.y);
  expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(mapBox.x + mapBox.width);
  expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(mapBox.y + mapBox.height);
});
