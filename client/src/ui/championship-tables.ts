/**
 * The championship's tables: the drivers' standings (whole, or the top and the drivers around
 * the player) and SRL GT's makes. Shared by the championship's pages and a round's results.
 */
import {
  GT_MAKES,
  makeStandings,
  PLAYER_ENTRANT_ID,
  type Season,
  type StandingsRow,
  seasonEntrants,
  seasonStandings,
} from "@game/shared";
import { el, makeMark } from "./dom.js";

/** An entrant's name: the player's card name, or the rival's own. */
export function entrantName(season: Season, entrant: string, playerName: string): string {
  if (entrant === PLAYER_ENTRANT_ID) return playerName;
  return seasonEntrants(season).find((e) => e.id === entrant)?.name ?? entrant;
}

/**
 * The rows of a short table: the top `top`, then the player and one driver either side.
 * Indices into the standings, in order.
 */
export function shortRows(count: number, player: number, top = 3): number[] {
  const rows = new Set<number>();
  for (let i = 0; i < Math.min(top, count); i++) rows.add(i);
  if (player >= 0)
    for (let i = player - 1; i <= player + 1; i++) if (i >= 0 && i < count) rows.add(i);
  return [...rows].sort((a, b) => a - b);
}

export interface StandingsOptions {
  readonly playerName: string;
  /** Only the top and around the player. */
  readonly short?: boolean;
  /** Points just gained, shown after the total. */
  readonly gained?: ReadonlyMap<string, number>;
}

export function standingsTable(season: Season, options: StandingsOptions): HTMLElement {
  const { playerName, short = false, gained } = options;
  const table = el("table", short ? "standings-table short" : "classification standings-table");
  table.dataset.field = short ? "standings-short" : "standings";
  const body = el("tbody");
  if (!short) {
    const head = el("tr");
    for (const t of ["Pos", "Driver", "No.", "Pts", "Wins"]) head.append(el("th", "", t));
    const thead = el("thead");
    thead.append(head);
    table.append(thead);
  }
  const entrants = new Map(seasonEntrants(season).map((e) => [e.id, e]));
  const rows: StandingsRow[] = seasonStandings(season);
  const shown = short
    ? shortRows(
        rows.length,
        rows.findIndex((r) => r.entrant === PLAYER_ENTRANT_ID),
      )
    : rows.map((_, i) => i);
  shown.forEach((index, i) => {
    const row = rows[index];
    if (!row) return;
    const e = entrants.get(row.entrant);
    const tr = el("tr", row.entrant === PLAYER_ENTRANT_ID ? "player" : "");
    // Places left out of the short table show as a gap.
    if (i > 0 && index !== (shown[i - 1] ?? 0) + 1) tr.classList.add("after-gap");
    tr.dataset.entrant = row.entrant;
    const pts = el("td", "pts", String(row.points));
    const add = gained?.get(row.entrant);
    if (add !== undefined && add > 0) pts.append(el("span", "gain", ` +${add}`));
    const name = row.entrant === PLAYER_ENTRANT_ID ? playerName : (e?.name ?? row.entrant);
    const driver = el("td", "car", name);
    const mark = makeMark(e?.make);
    if (mark) driver.prepend(mark);
    tr.append(el("td", "pos", String(row.rank)), driver);
    if (!short) tr.append(el("td", "num", e?.number ?? ""));
    tr.append(pts);
    if (!short) tr.append(el("td", "wins", String(row.wins)));
    body.append(tr);
  });
  table.append(body);
  return table;
}

/** SRL GT (prompt 17): the makes' table, points per make. */
export function makesTable(season: Season): HTMLElement {
  const table = el("table", "classification standings-table");
  table.dataset.field = "makes";
  const head = el("tr");
  for (const t of ["Pos", "Make", "Pts"]) head.append(el("th", "", t));
  const thead = el("thead");
  thead.append(head);
  const body = el("tbody");
  makeStandings(season).forEach((row, i) => {
    const tr = el("tr");
    tr.dataset.make = row.make;
    const name = el("td", "car", GT_MAKES[row.make].name);
    const mark = makeMark(row.make);
    if (mark) name.prepend(mark);
    tr.append(el("td", "pos", String(i + 1)), name, el("td", "pts", String(row.points)));
    body.append(tr);
  });
  table.append(thead, body);
  return table;
}
