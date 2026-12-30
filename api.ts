import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LEAGUE_IDS } from "./leagues";

const boardInput = z.object({
  date: z.string().regex(/^\d{8}$/),
  leagues: z.array(z.enum(LEAGUE_IDS)).min(1).max(LEAGUE_IDS.length),
});

const matchInput = z.object({
  league: z.enum(LEAGUE_IDS),
  id: z.string().regex(/^\d{5,12}$/),
});

const tableInput = z.object({
  league: z.enum(LEAGUE_IDS),
});

export const getBoard = createServerFn({ method: "GET" })
  .validator(boardInput)
  .handler(async ({ data }) => {
    const { loadBoard } = await import("./espn.server");
    return loadBoard(data.date, data.leagues);
  });

export const getMatch = createServerFn({ method: "GET" })
  .validator(matchInput)
  .handler(async ({ data }) => {
    const { loadMatch } = await import("./espn.server");
    return loadMatch(data.league, data.id);
  });

export const getTable = createServerFn({ method: "GET" })
  .validator(tableInput)
  .handler(async ({ data }) => {
    const { loadTable } = await import("./espn.server");
    return loadTable(data.league);
  });
