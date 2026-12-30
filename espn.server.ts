import { statusLabel } from "./format";
import { isLeagueId, leagueMeta, type LeagueId } from "./leagues";
import { teamAr } from "./names";
import type {
  BoardPayload,
  EventKind,
  FeedItem,
  FeedKind,
  LinePlayer,
  Lineup,
  Match,
  MatchDetail,
  MatchEvent,
  Side,
  StatLine,
  TableGroup,
  TablePayload,
  TableRow,
} from "./types";

const TTL_BOARD = 20_000;
const TTL_MATCH = 12_000;
const TTL_TABLE = 5 * 60_000;

const cache = new Map<string, { at: number; value: unknown }>();

const STAT_LABELS: Record<string, string> = {
  possessionPct: "الاستحواذ",
  totalShots: "التسديدات",
  shotsOnTarget: "على المرمى",
  wonCorners: "الركنيات",
  foulsCommitted: "الأخطاء",
  yellowCards: "البطاقات الصفراء",
  redCards: "البطاقات الحمراء",
  offsides: "التسلل",
  saves: "التصديات",
  passPct: "دقة التمرير",
  accuratePasses: "تمريرات ناجحة",
};

const MOMENT_AR: Record<string, { label: string; kind: FeedKind }> = {
  Kickoff: { label: "صافرة البداية", kind: "whistle" },
  Halftime: { label: "نهاية الشوط الأول", kind: "whistle" },
  "Start 2nd Half": { label: "بداية الشوط الثاني", kind: "whistle" },
  "End Regular Time": { label: "نهاية الوقت الأصلي", kind: "whistle" },
  Goal: { label: "هدف", kind: "goal" },
  "Penalty - Scored": { label: "ركلة جزاء", kind: "goal" },
  "Yellow Card": { label: "بطاقة صفراء", kind: "card" },
  "Red Card": { label: "بطاقة حمراء", kind: "card" },
  Substitution: { label: "تبديل", kind: "sub" },
  "Start Delay": { label: "توقف", kind: "whistle" },
  "End Delay": { label: "استئناف", kind: "whistle" },
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback;
}

function num(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) return Number(value);
  return 0;
}

async function espn(path: string): Promise<unknown> {
  const response = await fetch(`https://site.api.espn.com${path}`, {
    headers: {
      accept: "application/json",
      "user-agent": "StadFootball/1.0",
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw new Error(`تعذر جلب البيانات (${response.status})`);
  }
  return response.json() as Promise<unknown>;
}

async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

function hexColor(value: unknown): string {
  const raw = str(value).replace("#", "");
  return /^[0-9a-fA-F]{6}$/.test(raw) ? `#${raw}` : "";
}

function logoOf(team: Record<string, unknown> | null): string {
  if (!team) return "";
  const direct = str(team.logo);
  if (direct) return direct;
  for (const item of asArray(team.logos)) {
    const href = str(asRecord(item)?.href);
    if (href) return href;
  }
  return "";
}

function sideFrom(value: unknown): Side {
  const record = asRecord(value);
  const team = asRecord(record?.team);
  const name = str(team?.displayName) || str(team?.name) || "فريق";
  return {
    id: str(team?.id) || str(record?.id),
    name,
    nameAr: teamAr(name),
    abbr: str(team?.abbreviation) || name.slice(0, 3).toUpperCase(),
    logo: logoOf(team),
    score: str(record?.score, "0"),
    winner: record?.winner === true,
    color: hexColor(team?.color),
  };
}

function eventKind(detail: Record<string, unknown>): EventKind | null {
  if (detail.yellowCard === true) return "yellow";
  if (detail.redCard === true) return "red";
  if (detail.scoringPlay !== true) return null;
  if (detail.ownGoal === true) return "own";
  if (detail.penaltyKick === true) return "penalty";
  return "goal";
}

function eventsFrom(competition: Record<string, unknown>): MatchEvent[] {
  const events: MatchEvent[] = [];
  for (const item of asArray(competition.details)) {
    const detail = asRecord(item);
    if (!detail) continue;
    const kind = eventKind(detail);
    if (!kind) continue;
    const clock = asRecord(detail.clock);
    const team = asRecord(detail.team);
    const athletes = asArray(detail.athletesInvolved);
    const athlete = asRecord(athletes[0]);
    const player =
      str(athlete?.displayName) || str(athlete?.shortName) || str(athlete?.fullName) || "";
    events.push({
      id: `${str(team?.id)}-${str(clock?.displayValue)}-${kind}-${player}`,
      minute: str(clock?.displayValue),
      clock: num(clock?.value),
      teamId: str(team?.id),
      player,
      kind,
    });
  }
  events.sort((a, b) => a.clock - b.clock);
  return events;
}

function broadcastersFrom(competition: Record<string, unknown>): string[] {
  const names = new Set<string>();
  const buckets = [...asArray(competition.geoBroadcasts), ...asArray(competition.broadcasts)];
  for (const item of buckets) {
    const record = asRecord(item);
    if (!record) continue;
    const media = asRecord(record.media);
    const name = str(media?.shortName) || str(media?.name) || str(asArray(record.names)[0]);
    if (name) names.add(name);
  }
  return [...names];
}

function venueFrom(competition: Record<string, unknown>, event: Record<string, unknown>): string {
  const venue = asRecord(competition.venue) ?? asRecord(event.venue);
  if (!venue) return "";
  const address = asRecord(venue.address);
  const city = str(address?.city);
  const name = str(venue.fullName) || str(venue.displayName);
  return [name, city].filter(Boolean).join(" · ");
}

function matchFrom(event: unknown, league: LeagueId): Match | null {
  const record = asRecord(event);
  const competition = asRecord(asArray(record?.competitions)[0]);
  if (!record || !competition) return null;
  const meta = leagueMeta(league);
  const competitors = asArray(competition.competitors)
    .map((item) => {
      const record = asRecord(item);
      if (!record) return null;
      return { homeAway: str(record.homeAway), side: sideFrom(item) };
    })
    .filter((item): item is { homeAway: string; side: Side } => Boolean(item));
  const home = competitors.find((item) => item.homeAway === "home")?.side ?? competitors[0]?.side;
  const away = competitors.find((item) => item.homeAway === "away")?.side ?? competitors[1]?.side;
  if (!home || !away) return null;
  const status = asRecord(competition.status) ?? asRecord(record.status);
  const type = asRecord(status?.type);
  const stateRaw = str(type?.state);
  const state = stateRaw === "in" || stateRaw === "post" ? stateRaw : "pre";
  const clock = str(status?.displayClock);
  return {
    id: str(record.id) || str(competition.id),
    league,
    leagueName: meta?.name ?? league,
    kickoff: str(competition.date) || str(record.date),
    state,
    status: statusLabel({
      state,
      name: str(type?.name),
      shortDetail: str(type?.shortDetail) || str(type?.detail),
      clock,
    }),
    clock,
    venue: venueFrom(competition, record),
    home,
    away,
    events: eventsFrom(competition),
    broadcasters: broadcastersFrom(competition),
  };
}

export async function loadBoard(date: string, leagues: LeagueId[]): Promise<BoardPayload> {
  const key = `board:${date}:${leagues.join(",")}`;
  return cached(key, TTL_BOARD, async () => {
    const settled = await Promise.allSettled(
      leagues.map(async (league) => {
        const data = await espn(`/apis/site/v2/sports/soccer/${league}/scoreboard?dates=${date}`);
        const events = asArray(asRecord(data)?.events);
        return events
          .map((event) => matchFrom(event, league))
          .filter((match): match is Match => Boolean(match?.id));
      }),
    );
    const matches = settled.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
    if (matches.length === 0 && settled.every((result) => result.status === "rejected")) {
      throw new Error("تعذر الاتصال بمصدر النتائج. حاول بعد لحظات.");
    }
    matches.sort((a, b) => {
      const rank = (state: Match["state"]) => (state === "in" ? 0 : state === "pre" ? 1 : 2);
      const byState = rank(a.state) - rank(b.state);
      if (byState !== 0) return byState;
      return a.kickoff.localeCompare(b.kickoff);
    });
    return { date, updatedAt: new Date().toISOString(), matches };
  });
}

function statNumber(value: string): number {
  const parsed = Number(value.replace("%", "").replace(",", ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function displayStat(name: string, value: string): string {
  if (!value) return "0";
  if (name === "passPct" || name === "shotPct" || name === "crossPct") {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed <= 1) return `${Math.round(parsed * 100)}%`;
    if (!value.includes("%")) return `${value}%`;
  }
  if (name === "possessionPct" && !value.includes("%")) return `${value}%`;
  return value;
}

function lineupFrom(value: unknown): Lineup {
  const record = asRecord(value);
  const players = asArray(record?.roster).map((item, index) => {
    const row = asRecord(item);
    const athlete = asRecord(row?.athlete);
    const position = asRecord(row?.position);
    const player: LinePlayer = {
      id: str(athlete?.id) || `${index}`,
      name: str(athlete?.displayName) || str(athlete?.shortName) || "لاعب",
      jersey: str(row?.jersey),
      position: str(position?.abbreviation) || str(position?.name),
      place: str(row?.formationPlace),
      starter: row?.starter === true,
    };
    return player;
  });
  return {
    formation: str(record?.formation),
    xi: players.filter((player) => player.starter),
    bench: players.filter((player) => !player.starter),
  };
}

function feedFrom(summary: Record<string, unknown>): FeedItem[] {
  const source = asArray(summary.keyEvents);
  const items: FeedItem[] = [];
  for (const item of source) {
    const record = asRecord(item);
    if (!record) continue;
    const type = asRecord(record.type);
    const typeText = str(type?.text);
    const moment = MOMENT_AR[typeText] ?? { label: "حدث", kind: "note" as const };
    const clock = asRecord(record.clock);
    const minute = str(clock?.displayValue);
    const text = str(record.text) || str(record.shortText) || typeText;
    items.push({
      id: str(record.id) || `${typeText}-${minute}-${text}`,
      minute,
      text,
      label: moment.label,
      kind: moment.kind,
    });
  }
  if (items.length > 0) return items.reverse();
  return asArray(summary.commentary)
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .slice(-40)
    .reverse()
    .map((item, index) => ({
      id: `c-${str(item.sequence, String(index))}`,
      minute: str(asRecord(item.time)?.displayValue),
      text: str(item.text),
      label: "تعليق",
      kind: "note" as const,
    }))
    .filter((item) => item.text);
}

function newsFrom(summary: Record<string, unknown>): { title: string; href: string }[] {
  const news = asRecord(summary.news);
  const stories: { title: string; href: string }[] = [];
  for (const item of asArray(news?.articles).slice(0, 4)) {
    const article = asRecord(item);
    if (!article) continue;
    const title = str(article.headline) || str(article.title) || str(article.description);
    if (!title) continue;
    let href = "";
    for (const link of asArray(article.links)) {
      const record = asRecord(link);
      const candidate = str(record?.href);
      if (candidate.startsWith("http")) {
        href = candidate;
        break;
      }
    }
    stories.push({ title, href });
  }
  return stories;
}

function statsFrom(summary: Record<string, unknown>): StatLine[] {
  const box = asRecord(summary.boxscore);
  const teams = asArray(box?.teams).map(asRecord).filter((team): team is Record<string, unknown> => Boolean(team));
  const home = teams.find((team) => str(team.homeAway) === "home") ?? teams[0];
  const away = teams.find((team) => team !== home) ?? teams[1];
  if (!home || !away) return [];
  const awayStats = new Map(
    asArray(away.statistics)
      .map(asRecord)
      .filter((stat): stat is Record<string, unknown> => Boolean(stat))
      .map((stat) => [str(stat.name), str(stat.displayValue)] as const),
  );
  const lines: StatLine[] = [];
  for (const item of asArray(home.statistics)) {
    const stat = asRecord(item);
    if (!stat) continue;
    const key = str(stat.name);
    const label = STAT_LABELS[key];
    if (!label) continue;
    const homeValue = displayStat(key, str(stat.displayValue));
    const awayValue = displayStat(key, awayStats.get(key) ?? "0");
    lines.push({
      key,
      label,
      home: homeValue,
      away: awayValue,
      homeNum: statNumber(homeValue),
      awayNum: statNumber(awayValue),
    });
  }
  return lines;
}

export async function loadMatch(league: string, id: string): Promise<MatchDetail> {
  if (!isLeagueId(league) || !/^\d{5,12}$/.test(id)) {
    throw new Error("المباراة غير موجودة");
  }
  return cached(`match:${league}:${id}`, TTL_MATCH, async () => {
    const data = await espn(`/apis/site/v2/sports/soccer/${league}/summary?event=${id}`);
    const summary = asRecord(data);
    if (!summary) throw new Error("تعذر قراءة المباراة");
    const header = asRecord(summary.header);
    const match = matchFrom(header, league);
    if (!match) throw new Error("المباراة غير متاحة الآن");
    const rosters = asArray(summary.rosters).map(asRecord);
    const homeRoster = rosters.find((roster) => str(roster?.homeAway) === "home") ?? rosters[0];
    const awayRoster = rosters.find((roster) => roster !== homeRoster) ?? rosters[1];
    const broadcasters = [
      ...new Set([
        ...match.broadcasters,
        ...broadcastersFrom({ broadcasts: summary.broadcasts, geoBroadcasts: summary.geoBroadcasts }),
      ]),
    ];
    return {
      match: { ...match, broadcasters },
      stats: statsFrom(summary),
      homeLineup: lineupFrom(homeRoster),
      awayLineup: lineupFrom(awayRoster),
      feed: feedFrom(summary),
      news: newsFrom(summary),
    };
  });
}

function rowFrom(entry: unknown, index: number): TableRow | null {
  const record = asRecord(entry);
  const team = asRecord(record?.team);
  if (!record || !team) return null;
  const stats = new Map(
    asArray(record.stats)
      .map(asRecord)
      .filter((stat): stat is Record<string, unknown> => Boolean(stat))
      .map((stat) => [str(stat.name), str(stat.displayValue)] as const),
  );
  const name = str(team.displayName) || str(team.name);
  const logos = asArray(team.logos).map(asRecord);
  const logo = str(logos[0]?.href) || str(team.logo);
  return {
    rank: Number(stats.get("rank")) || index + 1,
    name,
    nameAr: teamAr(name),
    logo,
    played: stats.get("gamesPlayed") || "0",
    won: stats.get("wins") || "0",
    drawn: stats.get("ties") || "0",
    lost: stats.get("losses") || "0",
    gd: stats.get("pointDifferential") || "0",
    points: stats.get("points") || "0",
  };
}

function groupsFrom(node: unknown, inheritedName = ""): TableGroup[] {
  const record = asRecord(node);
  if (!record) return [];
  const groups: TableGroup[] = [];
  const standings = asRecord(record.standings);
  if (standings) {
    const rows = asArray(standings.entries)
      .map(rowFrom)
      .filter((row): row is TableRow => Boolean(row));
    if (rows.length > 0) {
      const rawName = str(record.name) || inheritedName || "الترتيب";
      groups.push({
        name: rawName.replace(/Group/i, "المجموعة").replace(/Eastern|Western/i, (part) => (part.toLowerCase() === "eastern" ? "الشرق" : "الغرب")),
        rows,
      });
    }
  }
  for (const child of asArray(record.children)) {
    groups.push(...groupsFrom(child, str(record.name)));
  }
  return groups;
}

export async function loadTable(league: LeagueId): Promise<TablePayload> {
  return cached(`table:${league}`, TTL_TABLE, async () => {
    const data = await espn(`/apis/v2/sports/soccer/${league}/standings`);
    const meta = leagueMeta(league);
    const groups = groupsFrom(data);
    if (groups.length === 0) throw new Error("جدول هذا الدوري غير متاح حالياً");
    return {
      league,
      leagueName: meta?.name ?? league,
      groups,
      updatedAt: new Date().toISOString(),
    };
  });
}
