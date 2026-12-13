import path from "node:path";
import { test } from "@playwright/test";

// Run with `npm run screenshots`. Virtual data only: the fixtures are the only source here.
const outDir = path.join(import.meta.dirname, "..", "docs", "screenshots");
const sizes = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

for (const size of sizes) {
  test(`screenshots at ${size.width}x${size.height}`, async ({ page }) => {
    const suffix = `${size.width}x${size.height}`;
    const shot = (name: string) =>
      page.screenshot({ path: path.join(outDir, `${name}-${suffix}.png`), fullPage: true });

    await page.setViewportSize(size);
    await page.goto("/");
    await page.getByRole("heading", { level: 1, name: "Lane scouting" }).waitFor();
    await page.locator(".map-clock").waitFor();
    await shot("01-initial");

    // A candidate the opponent never faced: a League reference game opens.
    await page.getByLabel("Candidate B Support").selectOption("Lulu");
    await page.getByTestId("league-reference").waitFor();
    await shot("02-league-reference");

    // A scene from the timeline.
    const scenes = page.getByRole("group", { name: "Scenes before and after the fight" });
    await scenes.getByRole("button", { name: /4:18/ }).click();
    await shot("03-timeline-scene");

    // A saved memo tied to that game and time.
    await page
      .getByLabel("Bot draft memo")
      .fill("Lulu peels the first dive. Hold the river ward until 3:30 and expect Vi on the 4:18 fight.");
    await page.getByRole("button", { name: "Save memo" }).click();
    await page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" }).waitFor();
    await shot("04-saved-memo");

    // Extra: a scene without positions keeps the timeline open.
    await page.getByLabel("Candidate B Support").selectOption("Karma");
    await scenes.getByRole("button", { name: /4:00/ }).click();
    await shot("05-no-position-scene");
  });
}
