export const LEAGUE_IDS = [
  "ksa.1",
  "uefa.champions",
  "eng.1",
  "esp.1",
  "ita.1",
  "ger.1",
  "fra.1",
  "uefa.europa",
  "afc.champions",
  "caf.champions",
] as const;

export type LeagueId = (typeof LEAGUE_IDS)[number];

export type LeagueMeta = {
  id: LeagueId;
  name: string;
  short: string;
  watch: string[];
};

export const LEAGUES: LeagueMeta[] = [
  { id: "ksa.1", name: "دوري روشن السعودي", short: "روشن", watch: ["SSC", "شاهد"] },
  { id: "uefa.champions", name: "دوري أبطال أوروبا", short: "الأبطال", watch: ["beIN SPORTS"] },
  { id: "eng.1", name: "الدوري الإنجليزي", short: "الإنجليزي", watch: ["beIN SPORTS"] },
  { id: "esp.1", name: "الدوري الإسباني", short: "الإسباني", watch: ["beIN SPORTS"] },
  { id: "ita.1", name: "الدوري الإيطالي", short: "الإيطالي", watch: ["beIN SPORTS"] },
  { id: "ger.1", name: "الدوري الألماني", short: "الألماني", watch: ["beIN SPORTS"] },
  { id: "fra.1", name: "الدوري الفرنسي", short: "الفرنسي", watch: ["beIN SPORTS"] },
  { id: "uefa.europa", name: "الدوري الأوروبي", short: "الأوروبي", watch: ["beIN SPORTS"] },
  { id: "afc.champions", name: "دوري أبطال آسيا", short: "آسيا", watch: ["beIN SPORTS", "SSC"] },
  { id: "caf.champions", name: "دوري أبطال أفريقيا", short: "أفريقيا", watch: ["beIN SPORTS"] },
];

const byId = new Map(LEAGUES.map((league) => [league.id, league]));

export function isLeagueId(value: string): value is LeagueId {
  return (LEAGUE_IDS as readonly string[]).includes(value);
}

export function leagueMeta(id: string): LeagueMeta | undefined {
  return isLeagueId(id) ? byId.get(id) : undefined;
}
