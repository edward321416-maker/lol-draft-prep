/**
 * The champions the virtual games use, with Riot's numeric key, the Data Dragon image id and the names Riot shows in each
 * language. Only these few fields of Data Dragon's champion lists are kept; `npm run champions:verify -- <folder>` checks
 * every entry (names, id, key, portrait) against the en_US and ko_KR champion.json of the same version.
 * Game records carry display names ("Kai'Sa", "Lee Sin"), so a champion is found by that exact name, then by its Data
 * Dragon id, then by a name with spaces and punctuation left out, or by its numeric key when a record carries one. A
 * champion that is not listed here is still shown by its record name; it only has no portrait.
 */
export const DDRAGON_VERSION = "16.20.1";

export interface ChampionEntry {
  /** Data Dragon id: the image file name without its extension. */
  id: string;
  /** Riot's numeric champion key. */
  key: number;
  en: string;
  ko: string;
}

export const CHAMPIONS: readonly ChampionEntry[] = [
  { id: "Aatrox", key: 266, en: "Aatrox", ko: "아트록스" },
  { id: "Ahri", key: 103, en: "Ahri", ko: "아리" },
  { id: "Ashe", key: 22, en: "Ashe", ko: "애쉬" },
  { id: "Azir", key: 268, en: "Azir", ko: "아지르" },
  { id: "Braum", key: 201, en: "Braum", ko: "브라움" },
  { id: "Camille", key: 164, en: "Camille", ko: "카밀" },
  { id: "Ezreal", key: 81, en: "Ezreal", ko: "이즈리얼" },
  { id: "Fiora", key: 114, en: "Fiora", ko: "피오라" },
  { id: "Gnar", key: 150, en: "Gnar", ko: "나르" },
  { id: "Hecarim", key: 120, en: "Hecarim", ko: "헤카림" },
  { id: "Jax", key: 24, en: "Jax", ko: "잭스" },
  { id: "Jayce", key: 126, en: "Jayce", ko: "제이스" },
  { id: "Jinx", key: 222, en: "Jinx", ko: "징크스" },
  { id: "Kaisa", key: 145, en: "Kai'Sa", ko: "카이사" },
  { id: "Kalista", key: 429, en: "Kalista", ko: "칼리스타" },
  { id: "Karma", key: 43, en: "Karma", ko: "카르마" },
  { id: "Leona", key: 89, en: "Leona", ko: "레오나" },
  { id: "LeeSin", key: 64, en: "Lee Sin", ko: "리 신" },
  { id: "Lucian", key: 236, en: "Lucian", ko: "루시안" },
  { id: "Lulu", key: 117, en: "Lulu", ko: "룰루" },
  { id: "Maokai", key: 57, en: "Maokai", ko: "마오카이" },
  { id: "Nami", key: 267, en: "Nami", ko: "나미" },
  { id: "Nautilus", key: 111, en: "Nautilus", ko: "노틸러스" },
  { id: "Nidalee", key: 76, en: "Nidalee", ko: "니달리" },
  { id: "Orianna", key: 61, en: "Orianna", ko: "오리아나" },
  { id: "Ornn", key: 516, en: "Ornn", ko: "오른" },
  { id: "Poppy", key: 78, en: "Poppy", ko: "뽀삐" },
  { id: "Pyke", key: 555, en: "Pyke", ko: "파이크" },
  { id: "Rakan", key: 497, en: "Rakan", ko: "라칸" },
  { id: "Rell", key: 526, en: "Rell", ko: "렐" },
  { id: "Renekton", key: 58, en: "Renekton", ko: "레넥톤" },
  { id: "Rumble", key: 68, en: "Rumble", ko: "럼블" },
  { id: "Sejuani", key: 113, en: "Sejuani", ko: "세주아니" },
  { id: "Skarner", key: 72, en: "Skarner", ko: "스카너" },
  { id: "Syndra", key: 134, en: "Syndra", ko: "신드라" },
  { id: "Taliyah", key: 163, en: "Taliyah", ko: "탈리야" },
  { id: "Thresh", key: 412, en: "Thresh", ko: "쓰레쉬" },
  { id: "Vi", key: 254, en: "Vi", ko: "바이" },
  { id: "Viego", key: 234, en: "Viego", ko: "비에고" },
];

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const byName = new Map(CHAMPIONS.map((entry) => [entry.en, entry]));
const byId = new Map(CHAMPIONS.map((entry) => [entry.id, entry]));
const byKey = new Map(CHAMPIONS.map((entry) => [entry.key, entry]));
const bySquashed = new Map(CHAMPIONS.flatMap((entry) => [[squash(entry.en), entry] as const, [squash(entry.id), entry] as const]));

/**
 * The catalog entry for a champion named in a game record (or numbered by its Riot key), or undefined for a champion that
 * is not listed. A string of digits is a key: no champion is named with digits only.
 */
export function findChampion(name: string | number): ChampionEntry | undefined {
  if (typeof name === "number") return byKey.get(name);
  if (/^\d+$/.test(name)) return byKey.get(Number(name));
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
