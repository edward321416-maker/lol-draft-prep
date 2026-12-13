import { findChampion } from "./catalog.ts";

/**
 * Riot Games Data Dragon images (see src/assets/ddragon/README.md). Vite turns each file into a URL, or into inline data in
 * the offline demo, so the app needs no network. A champion without a file here is drawn as text and role by <Face>.
 */
const champions = import.meta.glob("../assets/ddragon/16.20.1/champion/*.png", { eager: true, query: "?url", import: "default" }) as Record<
  string,
  string
>;
const maps = import.meta.glob("../assets/ddragon/16.20.1/map/map11.png", { eager: true, query: "?url", import: "default" }) as Record<
  string,
  string
>;

const portraitById = new Map(
  Object.entries(champions).map(([file, url]) => [file.slice(file.lastIndexOf("/") + 1, -".png".length), url] as const),
);

/** The portrait of a champion named in a game record, or undefined when there is none. */
export function portraitUrl(name: string): string | undefined {
  const entry = findChampion(name);
  return entry ? portraitById.get(entry.id) : undefined;
}

/** The Summoner's Rift minimap (Data Dragon map11), the ground the observed positions are drawn on. */
export const MAP_URL: string | undefined = Object.values(maps)[0];
