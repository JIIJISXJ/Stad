import type { LeagueId } from "./leagues";

export type MatchState = "pre" | "in" | "post";

export type Side = {
  id: string;
  name: string;
  nameAr: string;
  abbr: string;
  logo: string;
  score: string;
  winner: boolean;
  color: string;
};

export type EventKind = "goal" | "penalty" | "own" | "yellow" | "red";

export type MatchEvent = {
  id: string;
  minute: string;
  clock: number;
  teamId: string;
  player: string;
  kind: EventKind;
};

export type Match = {
  id: string;
  league: LeagueId;
  leagueName: string;
  kickoff: string;
  state: MatchState;
  status: string;
  clock: string;
  venue: string;
  home: Side;
  away: Side;
  events: MatchEvent[];
  broadcasters: string[];
};

export type StatLine = {
  key: string;
  label: string;
  home: string;
  away: string;
  homeNum: number;
  awayNum: number;
};

export type LinePlayer = {
  id: string;
  name: string;
  jersey: string;
  position: string;
  place: string;
  starter: boolean;
};

export type Lineup = {
  formation: string;
  xi: LinePlayer[];
  bench: LinePlayer[];
};

export type FeedKind = "goal" | "card" | "sub" | "whistle" | "note";

export type FeedItem = {
  id: string;
  minute: string;
  text: string;
  label: string;
  kind: FeedKind;
};

export type Story = {
  title: string;
  href: string;
};

export type MatchDetail = {
  match: Match;
  stats: StatLine[];
  homeLineup: Lineup;
  awayLineup: Lineup;
  feed: FeedItem[];
  news: Story[];
};

export type TableRow = {
  rank: number;
  name: string;
  nameAr: string;
  logo: string;
  played: string;
  won: string;
  drawn: string;
  lost: string;
  gd: string;
  points: string;
};

export type TableGroup = {
  name: string;
  rows: TableRow[];
};

export type BoardPayload = {
  date: string;
  updatedAt: string;
  matches: Match[];
};

export type TablePayload = {
  league: LeagueId;
  leagueName: string;
  groups: TableGroup[];
  updatedAt: string;
};
