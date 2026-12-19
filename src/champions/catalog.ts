/**
 * The complete practice roster, with Riot's numeric key, the Data Dragon image id and the names Riot shows in each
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
  { id: "Akali", key: 84, en: "Akali", ko: "아칼리" },
  { id: "Akshan", key: 166, en: "Akshan", ko: "아크샨" },
  { id: "Alistar", key: 12, en: "Alistar", ko: "알리스타" },
  { id: "Ambessa", key: 799, en: "Ambessa", ko: "암베사" },
  { id: "Amumu", key: 32, en: "Amumu", ko: "아무무" },
  { id: "Anivia", key: 34, en: "Anivia", ko: "애니비아" },
  { id: "Annie", key: 1, en: "Annie", ko: "애니" },
  { id: "Aphelios", key: 523, en: "Aphelios", ko: "아펠리오스" },
  { id: "Ashe", key: 22, en: "Ashe", ko: "애쉬" },
  { id: "AurelionSol", key: 136, en: "Aurelion Sol", ko: "아우렐리온 솔" },
  { id: "Aurora", key: 893, en: "Aurora", ko: "오로라" },
  { id: "Azir", key: 268, en: "Azir", ko: "아지르" },
  { id: "Bard", key: 432, en: "Bard", ko: "바드" },
  { id: "Belveth", key: 200, en: "Bel'Veth", ko: "벨베스" },
  { id: "Blitzcrank", key: 53, en: "Blitzcrank", ko: "블리츠크랭크" },
  { id: "Brand", key: 63, en: "Brand", ko: "브랜드" },
  { id: "Braum", key: 201, en: "Braum", ko: "브라움" },
  { id: "Briar", key: 233, en: "Briar", ko: "브라이어" },
  { id: "Caitlyn", key: 51, en: "Caitlyn", ko: "케이틀린" },
  { id: "Camille", key: 164, en: "Camille", ko: "카밀" },
  { id: "Cassiopeia", key: 69, en: "Cassiopeia", ko: "카시오페아" },
  { id: "Chogath", key: 31, en: "Cho'Gath", ko: "초가스" },
  { id: "Corki", key: 42, en: "Corki", ko: "코르키" },
  { id: "Darius", key: 122, en: "Darius", ko: "다리우스" },
  { id: "Diana", key: 131, en: "Diana", ko: "다이애나" },
  { id: "Draven", key: 119, en: "Draven", ko: "드레이븐" },
  { id: "DrMundo", key: 36, en: "Dr. Mundo", ko: "문도 박사" },
  { id: "Ekko", key: 245, en: "Ekko", ko: "에코" },
  { id: "Elise", key: 60, en: "Elise", ko: "엘리스" },
  { id: "Evelynn", key: 28, en: "Evelynn", ko: "이블린" },
  { id: "Ezreal", key: 81, en: "Ezreal", ko: "이즈리얼" },
  { id: "Fiddlesticks", key: 9, en: "Fiddlesticks", ko: "피들스틱" },
  { id: "Fiora", key: 114, en: "Fiora", ko: "피오라" },
  { id: "Fizz", key: 105, en: "Fizz", ko: "피즈" },
  { id: "Galio", key: 3, en: "Galio", ko: "갈리오" },
  { id: "Gangplank", key: 41, en: "Gangplank", ko: "갱플랭크" },
  { id: "Garen", key: 86, en: "Garen", ko: "가렌" },
  { id: "Gnar", key: 150, en: "Gnar", ko: "나르" },
  { id: "Gragas", key: 79, en: "Gragas", ko: "그라가스" },
  { id: "Graves", key: 104, en: "Graves", ko: "그레이브즈" },
  { id: "Gwen", key: 887, en: "Gwen", ko: "그웬" },
  { id: "Hecarim", key: 120, en: "Hecarim", ko: "헤카림" },
  { id: "Heimerdinger", key: 74, en: "Heimerdinger", ko: "하이머딩거" },
  { id: "Hwei", key: 910, en: "Hwei", ko: "흐웨이" },
  { id: "Illaoi", key: 420, en: "Illaoi", ko: "일라오이" },
  { id: "Irelia", key: 39, en: "Irelia", ko: "이렐리아" },
  { id: "Ivern", key: 427, en: "Ivern", ko: "아이번" },
  { id: "Janna", key: 40, en: "Janna", ko: "잔나" },
  { id: "JarvanIV", key: 59, en: "Jarvan IV", ko: "자르반 4세" },
  { id: "Jax", key: 24, en: "Jax", ko: "잭스" },
  { id: "Jayce", key: 126, en: "Jayce", ko: "제이스" },
  { id: "Jhin", key: 202, en: "Jhin", ko: "진" },
  { id: "Jinx", key: 222, en: "Jinx", ko: "징크스" },
  { id: "Kaisa", key: 145, en: "Kai'Sa", ko: "카이사" },
  { id: "Kalista", key: 429, en: "Kalista", ko: "칼리스타" },
  { id: "Karma", key: 43, en: "Karma", ko: "카르마" },
  { id: "Karthus", key: 30, en: "Karthus", ko: "카서스" },
  { id: "Kassadin", key: 38, en: "Kassadin", ko: "카사딘" },
  { id: "Katarina", key: 55, en: "Katarina", ko: "카타리나" },
  { id: "Kayle", key: 10, en: "Kayle", ko: "케일" },
  { id: "Kayn", key: 141, en: "Kayn", ko: "케인" },
  { id: "Kennen", key: 85, en: "Kennen", ko: "케넨" },
  { id: "Khazix", key: 121, en: "Kha'Zix", ko: "카직스" },
  { id: "Kindred", key: 203, en: "Kindred", ko: "킨드레드" },
  { id: "Kled", key: 240, en: "Kled", ko: "클레드" },
  { id: "KogMaw", key: 96, en: "Kog'Maw", ko: "코그모" },
  { id: "KSante", key: 897, en: "K'Sante", ko: "크산테" },
  { id: "Leblanc", key: 7, en: "LeBlanc", ko: "르블랑" },
  { id: "LeeSin", key: 64, en: "Lee Sin", ko: "리 신" },
  { id: "Leona", key: 89, en: "Leona", ko: "레오나" },
  { id: "Lillia", key: 876, en: "Lillia", ko: "릴리아" },
  { id: "Lissandra", key: 127, en: "Lissandra", ko: "리산드라" },
  { id: "Locke", key: 805, en: "Locke", ko: "로크" },
  { id: "Lucian", key: 236, en: "Lucian", ko: "루시안" },
  { id: "Lulu", key: 117, en: "Lulu", ko: "룰루" },
  { id: "Lux", key: 99, en: "Lux", ko: "럭스" },
  { id: "Malphite", key: 54, en: "Malphite", ko: "말파이트" },
  { id: "Malzahar", key: 90, en: "Malzahar", ko: "말자하" },
  { id: "Maokai", key: 57, en: "Maokai", ko: "마오카이" },
  { id: "MasterYi", key: 11, en: "Master Yi", ko: "마스터 이" },
  { id: "Mel", key: 800, en: "Mel", ko: "멜" },
  { id: "Milio", key: 902, en: "Milio", ko: "밀리오" },
  { id: "MissFortune", key: 21, en: "Miss Fortune", ko: "미스 포츈" },
  { id: "MonkeyKing", key: 62, en: "Wukong", ko: "오공" },
  { id: "Mordekaiser", key: 82, en: "Mordekaiser", ko: "모데카이저" },
  { id: "Morgana", key: 25, en: "Morgana", ko: "모르가나" },
  { id: "Naafiri", key: 950, en: "Naafiri", ko: "나피리" },
  { id: "Nami", key: 267, en: "Nami", ko: "나미" },
  { id: "Nasus", key: 75, en: "Nasus", ko: "나서스" },
  { id: "Nautilus", key: 111, en: "Nautilus", ko: "노틸러스" },
  { id: "Neeko", key: 518, en: "Neeko", ko: "니코" },
  { id: "Nidalee", key: 76, en: "Nidalee", ko: "니달리" },
  { id: "Nilah", key: 895, en: "Nilah", ko: "닐라" },
  { id: "Nocturne", key: 56, en: "Nocturne", ko: "녹턴" },
  { id: "Nunu", key: 20, en: "Nunu & Willump", ko: "누누와 윌럼프" },
  { id: "Olaf", key: 2, en: "Olaf", ko: "올라프" },
  { id: "Orianna", key: 61, en: "Orianna", ko: "오리아나" },
  { id: "Ornn", key: 516, en: "Ornn", ko: "오른" },
  { id: "Pantheon", key: 80, en: "Pantheon", ko: "판테온" },
  { id: "Poppy", key: 78, en: "Poppy", ko: "뽀삐" },
  { id: "Pyke", key: 555, en: "Pyke", ko: "파이크" },
  { id: "Qiyana", key: 246, en: "Qiyana", ko: "키아나" },
  { id: "Quinn", key: 133, en: "Quinn", ko: "퀸" },
  { id: "Rakan", key: 497, en: "Rakan", ko: "라칸" },
  { id: "Rammus", key: 33, en: "Rammus", ko: "람머스" },
  { id: "RekSai", key: 421, en: "Rek'Sai", ko: "렉사이" },
  { id: "Rell", key: 526, en: "Rell", ko: "렐" },
  { id: "Renata", key: 888, en: "Renata Glasc", ko: "레나타 글라스크" },
  { id: "Renekton", key: 58, en: "Renekton", ko: "레넥톤" },
  { id: "Rengar", key: 107, en: "Rengar", ko: "렝가" },
  { id: "Riven", key: 92, en: "Riven", ko: "리븐" },
  { id: "Rumble", key: 68, en: "Rumble", ko: "럼블" },
  { id: "Ryze", key: 13, en: "Ryze", ko: "라이즈" },
  { id: "Samira", key: 360, en: "Samira", ko: "사미라" },
  { id: "Sejuani", key: 113, en: "Sejuani", ko: "세주아니" },
  { id: "Senna", key: 235, en: "Senna", ko: "세나" },
  { id: "Seraphine", key: 147, en: "Seraphine", ko: "세라핀" },
  { id: "Sett", key: 875, en: "Sett", ko: "세트" },
  { id: "Shaco", key: 35, en: "Shaco", ko: "샤코" },
  { id: "Shen", key: 98, en: "Shen", ko: "쉔" },
  { id: "Shyvana", key: 102, en: "Shyvana", ko: "쉬바나" },
  { id: "Singed", key: 27, en: "Singed", ko: "신지드" },
  { id: "Sion", key: 14, en: "Sion", ko: "사이온" },
  { id: "Sivir", key: 15, en: "Sivir", ko: "시비르" },
  { id: "Skarner", key: 72, en: "Skarner", ko: "스카너" },
  { id: "Smolder", key: 901, en: "Smolder", ko: "스몰더" },
  { id: "Sona", key: 37, en: "Sona", ko: "소나" },
  { id: "Soraka", key: 16, en: "Soraka", ko: "소라카" },
  { id: "Swain", key: 50, en: "Swain", ko: "스웨인" },
  { id: "Sylas", key: 517, en: "Sylas", ko: "사일러스" },
  { id: "Syndra", key: 134, en: "Syndra", ko: "신드라" },
  { id: "TahmKench", key: 223, en: "Tahm Kench", ko: "탐 켄치" },
  { id: "Taliyah", key: 163, en: "Taliyah", ko: "탈리야" },
  { id: "Talon", key: 91, en: "Talon", ko: "탈론" },
  { id: "Taric", key: 44, en: "Taric", ko: "타릭" },
  { id: "Teemo", key: 17, en: "Teemo", ko: "티모" },
  { id: "Thresh", key: 412, en: "Thresh", ko: "쓰레쉬" },
  { id: "Tristana", key: 18, en: "Tristana", ko: "트리스타나" },
  { id: "Trundle", key: 48, en: "Trundle", ko: "트런들" },
  { id: "Tryndamere", key: 23, en: "Tryndamere", ko: "트린다미어" },
  { id: "TwistedFate", key: 4, en: "Twisted Fate", ko: "트위스티드 페이트" },
  { id: "Twitch", key: 29, en: "Twitch", ko: "트위치" },
  { id: "Udyr", key: 77, en: "Udyr", ko: "우디르" },
  { id: "Urgot", key: 6, en: "Urgot", ko: "우르곳" },
  { id: "Varus", key: 110, en: "Varus", ko: "바루스" },
  { id: "Vayne", key: 67, en: "Vayne", ko: "베인" },
  { id: "Veigar", key: 45, en: "Veigar", ko: "베이가" },
  { id: "Velkoz", key: 161, en: "Vel'Koz", ko: "벨코즈" },
  { id: "Vex", key: 711, en: "Vex", ko: "벡스" },
  { id: "Vi", key: 254, en: "Vi", ko: "바이" },
  { id: "Viego", key: 234, en: "Viego", ko: "비에고" },
  { id: "Viktor", key: 112, en: "Viktor", ko: "빅토르" },
  { id: "Vladimir", key: 8, en: "Vladimir", ko: "블라디미르" },
  { id: "Volibear", key: 106, en: "Volibear", ko: "볼리베어" },
  { id: "Warwick", key: 19, en: "Warwick", ko: "워윅" },
  { id: "Xayah", key: 498, en: "Xayah", ko: "자야" },
  { id: "Xerath", key: 101, en: "Xerath", ko: "제라스" },
  { id: "XinZhao", key: 5, en: "Xin Zhao", ko: "신 짜오" },
  { id: "Yasuo", key: 157, en: "Yasuo", ko: "야스오" },
  { id: "Yone", key: 777, en: "Yone", ko: "요네" },
  { id: "Yorick", key: 83, en: "Yorick", ko: "요릭" },
  { id: "Yunara", key: 804, en: "Yunara", ko: "유나라" },
  { id: "Yuumi", key: 350, en: "Yuumi", ko: "유미" },
  { id: "Zaahen", key: 904, en: "Zaahen", ko: "자헨" },
  { id: "Zac", key: 154, en: "Zac", ko: "자크" },
  { id: "Zed", key: 238, en: "Zed", ko: "제드" },
  { id: "Zeri", key: 221, en: "Zeri", ko: "제리" },
  { id: "Ziggs", key: 115, en: "Ziggs", ko: "직스" },
  { id: "Zilean", key: 26, en: "Zilean", ko: "질리언" },
  { id: "Zoe", key: 142, en: "Zoe", ko: "조이" },
  { id: "Zyra", key: 143, en: "Zyra", ko: "자이라" },
];

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const byName = new Map(CHAMPIONS.flatMap((entry) => [[entry.en, entry] as const, [entry.ko, entry] as const]));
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
