import { cx } from "@tipprunde/ui";
import { BanIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { AppLink } from "#/components/app-link.tsx";
import { CellFlag } from "#/components/cell-flag.tsx";
import { useScopedPath } from "#/components/championship-scope.tsx";
import { useCurrentUser } from "#/components/use-current-user.ts";
import { viewedChampionshipContext } from "#/lib/context.ts";
import { getRanking } from "#/lib/ranking.server.ts";
import { getMatch, getRounds } from "#/lib/spiele.server.ts";
import { formatDate } from "#/lib/utils.ts";

import type { Route } from "./+types/detail";
import { MatchSwitch } from "./_match-switch.tsx";
import { type SortCol, type SortDir, SortableTh } from "./_sortable-th.tsx";

/** Column names as they are spoken — the headers abbreviate "Pkt". */
const SORT_NAMES: Record<SortCol, string> = { name: "Spieler", tip: "Tipp", points: "Punkte" };

// p-1 keeps the focus ring off the text, -m-1 takes the room back.
const navLinkClass =
  "text-subtle hover:text-app focus-visible:ring-accent -m-1 flex items-center gap-1 rounded-sm p-1 outline-none transition-colors focus-visible:ring-2";

type TipRow = {
  userId: number;
  name: string;
  slug: string;
  tip: string | null;
  points: number | null;
  joker: boolean | null;
  extraJoker: boolean | null;
};

/** "2:1" → [2, 1]; non-numeric parts sort last (99). */
function parseTip(tip: string): [number, number] {
  const [h, a] = tip.split(":").map(Number);
  return [Number.isNaN(h) ? 99 : h, Number.isNaN(a) ? 99 : a];
}

/** Tip-less / point-less rows always sink to the bottom, regardless of direction. */
function sortRows(rows: TipRow[], col: SortCol, dir: SortDir): TipRow[] {
  const factor = dir === "asc" ? 1 : -1;
  return rows.toSorted((a, b) => {
    if (col === "name") return factor * a.name.localeCompare(b.name, "de");
    if (col === "points") {
      if (a.points === null && b.points === null) return 0;
      if (a.points === null) return 1;
      if (b.points === null) return -1;
      return factor * (b.points - a.points);
    }
    if (a.tip === null && b.tip === null) return 0;
    if (a.tip === null) return 1;
    if (b.tip === null) return -1;
    const [ah, aa] = parseTip(a.tip);
    const [bh, ba] = parseTip(b.tip);
    return factor * (bh - ba - (ah - aa) || bh - ah);
  });
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const championship = context.get(viewedChampionshipContext);
  const nr = Number(params.nr);

  if (!championship || !Number.isInteger(nr)) {
    return { championshipName: championship?.name ?? null, match: null, ranking: [], rounds: [] };
  }

  const [match, ranking, rounds] = await Promise.all([
    getMatch(championship.id, nr),
    getRanking(championship.id),
    getRounds(championship.id),
  ]);

  return { championshipName: championship.name, match, ranking, rounds };
}

export default function MatchDetail({ loaderData }: Route.ComponentProps) {
  const { championshipName, match, ranking, rounds } = loaderData;
  const scoped = useScopedPath();
  const [sortCol, setSortCol] = useState<SortCol | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  // What the last sort did, for screen readers: the rows move silently, and
  // aria-sort is only read when focus reaches a header. Empty until the
  // first click, so nothing is announced on page load.
  const [sortAnnouncement, setSortAnnouncement] = useState("");
  const currentUserId = useCurrentUser()?.id;

  if (!match) {
    return (
      <div className="mx-auto w-full max-w-4xl py-8">
        <title>
          {championshipName ? `Spiele · ${championshipName} · runde.tips` : "Spiele · runde.tips"}
        </title>
        <p className="text-subtle py-16 text-center text-base">Spiel nicht gefunden.</p>
      </div>
    );
  }

  // The points segment gets its own CellFlag when this match doubled for
  // the lowest-match-sum round rule — everything else is plain text.
  const metaLead = [
    match.date ? formatDate(match.date) : null,
    match.liga,
    match.result ? `Ergebnis ${match.result}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const pointsLabel = match.points !== null ? `${match.points} Pkt` : null;

  function handleSort(col: SortCol) {
    if (sortCol !== col) {
      setSortCol(col);
      setSortDir("asc");
      setSortAnnouncement(`Sortiert nach ${SORT_NAMES[col]}, aufsteigend`);
    } else if (sortDir === "asc") {
      setSortDir("desc");
      setSortAnnouncement(`Sortiert nach ${SORT_NAMES[col]}, absteigend`);
    } else {
      setSortCol(null); // third click → back to ranking order
      setSortAnnouncement("Sortiert nach Tabellenplatz");
    }
  }

  const tipsByUser = new Map(match.tips.map((t) => [t.userId, t]));
  const rows: TipRow[] = ranking.map((p) => {
    const t = tipsByUser.get(p.userId);
    return {
      userId: p.userId,
      name: p.name,
      slug: p.slug,
      tip: t?.tip ?? null,
      points: t?.points ?? null,
      joker: t?.joker ?? null,
      extraJoker: t?.extraJoker ?? null,
    };
  });
  const sortedRows = sortCol ? sortRows(rows, sortCol, sortDir) : rows;

  return (
    <div className="mx-auto w-full max-w-4xl py-8">
      <title>{`Spiele · ${championshipName} · runde.tips`}</title>
      <div className="xs:px-0 relative flex flex-col items-center gap-2 px-4 lg:mb-6">
        <Link
          to={scoped("/spiele")}
          prefetch="intent"
          className={cx(navLinkClass, "mb-0 self-auto text-xs")}
        >
          <ChevronLeftIcon className="size-3" />
          Spielübersicht
        </Link>
        {/* From lg on, the links below sit left and right of this; the padding
            keeps their place free, so an even longer pairing wraps instead. */}
        <div className="flex items-center gap-1.5 lg:px-28">
          <h1
            className={cx(
              "page-title text-center text-3xl",
              match.excludedFromScoring && "text-subtle line-through",
            )}
          >
            <span className="sm:hidden">{match.paarungShort}</span>
            <span className="hidden sm:inline">{match.paarung}</span>
          </h1>
          <MatchSwitch rounds={rounds} currentNr={match.nr} />
        </div>
        <p className="text-subtle text-center text-sm">
          {metaLead}
          {pointsLabel && (
            <>
              {metaLead && " · "}
              {/* The padding only makes room for the flag — without it the
                  centered line would sit off-center. */}
              <span className={cx("relative inline-block", match.lowestSumBonus && "pr-6")}>
                {pointsLabel}
                {match.lowestSumBonus && (
                  <CellFlag
                    label="Niedrigste Spielsumme — Punkte werden verdoppelt"
                    className="right-1.5"
                  />
                )}
              </span>
            </>
          )}
          {/* Last field, independent of whether a result/points exist yet —
              a standing fact about the match. Same star-on-a-short-label
              pattern as the lowest-sum-bonus points above, just with its own
              fixed text instead of a number — no "– Pkt" alongside it, that
              would only repeat what this already says. */}
          {match.excludedFromScoring && (
            <>
              {(metaLead || pointsLabel) && " · "}
              <span className="relative inline-block pr-6">
                Nicht gewertet
                <CellFlag
                  icon={BanIcon}
                  tone="muted"
                  label="Das Spiel wurde aus der Wertung genommen"
                  className="right-1.5"
                />
              </span>
            </>
          )}
        </p>
        <div className="xs:px-0 mt-2 mb-4 flex w-full justify-between lg:pointer-events-none lg:absolute lg:inset-x-0 lg:top-1/2 lg:mt-0 lg:mb-0 lg:-translate-y-1/2">
          {match.prevNr !== null ? (
            <Link
              to={scoped(`/spiele/${match.prevNr}`)}
              prefetch="intent"
              className={cx(navLinkClass, "xs:ml-3 pointer-events-auto text-sm")}
            >
              <ChevronLeftIcon className="size-4" />
              Vorheriges
            </Link>
          ) : (
            <span />
          )}
          {match.nextNr !== null && (
            <Link
              to={scoped(`/spiele/${match.nextNr}`)}
              prefetch="intent"
              className={cx(navLinkClass, "xs:mr-3 pointer-events-auto text-sm")}
            >
              Nächstes
              <ChevronRightIcon className="size-4" />
            </Link>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl">
        <p role="status" className="sr-only">
          {sortAnnouncement}
        </p>
        <table aria-label={`Tipps zu Spiel ${match.nr}`} className="w-full text-base">
          <thead>
            <tr className="border-subtle bg-surface-raised text-muted border-b text-left text-xs tracking-wide uppercase">
              <SortableTh
                col="name"
                label="Spieler"
                align="left"
                sortCol={sortCol}
                sortDir={sortDir}
                onSort={handleSort}
              />
              {match.tipsPublished && (
                <SortableTh
                  col="tip"
                  label="Tipp"
                  align="center"
                  sortCol={sortCol}
                  sortDir={sortDir}
                  onSort={handleSort}
                />
              )}
              {match.tipsPublished && (
                <SortableTh
                  col="points"
                  label="Pkt"
                  align="center"
                  sortCol={sortCol}
                  sortDir={sortDir}
                  onSort={handleSort}
                />
              )}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => (
              <tr
                key={row.userId}
                className={cx(
                  "border-subtle border-b last:border-b-0",
                  match.excludedFromScoring && "text-subtle",
                  row.userId === currentUserId && "own-row",
                )}
              >
                <td className="xs:px-3 px-2 py-3 font-medium">
                  <AppLink href={scoped(`/tipps/${row.slug}`)}>{row.name}</AppLink>
                </td>
                {match.tipsPublished && (
                  <td className="xs:px-6 relative w-px px-3 py-3 text-center tabular-nums">
                    {row.tip ?? "–"}
                    {row.joker && <CellFlag label="Joker-Tipp" />}
                    {row.extraJoker && <CellFlag label="Zusatzjoker-Tipp" />}
                  </td>
                )}
                {match.tipsPublished && (
                  <td className="xs:pr-6 xs:pl-2 relative w-px py-3 pr-6 pl-1 text-right tabular-nums">
                    {row.points ?? "–"}
                    {match.lowestSumBonus && !!row.points && (
                      <CellFlag
                        label={`Niedrigste Spielsumme — Verdoppelt (${row.points / 2} → ${row.points})`}
                        className="right-1.5"
                      />
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
