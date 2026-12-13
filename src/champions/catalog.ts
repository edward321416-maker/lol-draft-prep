/**
 * The champions the virtual games use, with their Data Dragon image id and the names Riot shows in each language.
 * Game records carry display names ("Kai'Sa", "Lee Sin"), so a champion is found by that exact name, then by its Data
 * Dragon id, then by a name with spaces and punctuation left out. A champion that is not listed here is still shown by
 * its record name; it only has no portrait.
 */
export const DDRAGON_VERSION = "16.20.1";

export interface ChampionEntry {
  /** Data Dragon id: the image file name without its extension. */
  id: string;
  en: string;
  ko: string;
}

export const CHAMPIONS: readonly ChampionEntry[] = [
  { id: "Aatrox", en: "Aatrox", ko: "아트록스" },
  { id: "Ahri", en: "Ahri", ko: "아리" },
  { id: "Ashe", en: "Ashe", ko: "애쉬" },
  { id: "Azir", en: "Azir", ko: "아지르" },
  { id: "Braum", en: "Braum", ko: "브라움" },
  { id: "Camille", en: "Camille", ko: "카밀" },
  { id: "Ezreal", en: "Ezreal", ko: "이즈리얼" },
  { id: "Fiora", en: "Fiora", ko: "피오라" },
  { id: "Gnar", en: "Gnar", ko: "나르" },
  { id: "Hecarim", en: "Hecarim", ko: "헤카림" },
  { id: "Jax", en: "Jax", ko: "잭스" },
  { id: "Jayce", en: "Jayce", ko: "제이스" },
  { id: "Jinx", en: "Jinx", ko: "징크스" },
  { id: "Kaisa", en: "Kai'Sa", ko: "카이사" },
  { id: "Kalista", en: "Kalista", ko: "칼리스타" },
  { id: "Karma", en: "Karma", ko: "카르마" },
  { id: "Leona", en: "Leona", ko: "레오나" },
  { id: "LeeSin", en: "Lee Sin", ko: "리 신" },
  { id: "Lucian", en: "Lucian", ko: "루시안" },
  { id: "Lulu", en: "Lulu", ko: "룰루" },
  { id: "Maokai", en: "Maokai", ko: "마오카이" },
  { id: "Nami", en: "Nami", ko: "나미" },
  { id: "Nautilus", en: "Nautilus", ko: "노틸러스" },
  { id: "Nidalee", en: "Nidalee", ko: "니달리" },
  { id: "Orianna", en: "Orianna", ko: "오리아나" },
  { id: "Ornn", en: "Ornn", ko: "오른" },
  { id: "Poppy", en: "Poppy", ko: "뽀삐" },
  { id: "Pyke", en: "Pyke", ko: "파이크" },
  { id: "Rakan", en: "Rakan", ko: "라칸" },
  { id: "Rell", en: "Rell", ko: "렐" },
  { id: "Renekton", en: "Renekton", ko: "레넥톤" },
  { id: "Rumble", en: "Rumble", ko: "럼블" },
  { id: "Sejuani", en: "Sejuani", ko: "세주아니" },
  { id: "Skarner", en: "Skarner", ko: "스카너" },
  { id: "Syndra", en: "Syndra", ko: "신드라" },
  { id: "Taliyah", en: "Taliyah", ko: "탈리야" },
  { id: "Thresh", en: "Thresh", ko: "쓰레쉬" },
  { id: "Vi", en: "Vi", ko: "바이" },
  { id: "Viego", en: "Viego", ko: "비에고" },
];

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const byName = new Map(CHAMPIONS.map((entry) => [entry.en, entry]));
const byId = new Map(CHAMPIONS.map((entry) => [entry.id, entry]));
const bySquashed = new Map(CHAMPIONS.flatMap((entry) => [[squash(entry.en), entry] as const, [squash(entry.id), entry] as const]));

/** The catalog entry for a champion named in a game record, or undefined for a champion that is not listed. */
export function findChampion(name: string): ChampionEntry | undefined {
  return byName.get(name) ?? byId.get(name) ?? bySquashed.get(squash(name));
}

export type NameLocale = "en" | "ko";

/** The name to show: Korean for a listed champion in Korean, otherwise the name as the record spells it. */
export function championName(locale: NameLocale, name: string): string {
  const entry = findChampion(name);
  if (!entry) return name;
  return locale === "ko" ? entry.ko : entry.en;
}

/** Whether a champion matches what the coach typed, in either language, ignoring case, spaces and punctuation. */
export function matchesQuery(name: string, query: string): boolean {
  const wanted = squash(query);
  if (!wanted) return true;
  const entry = findChampion(name);
  const candidates = entry ? [entry.en, entry.ko, entry.id, name] : [name];
  return candidates.some((candidate) => squash(candidate).includes(wanted));
}
