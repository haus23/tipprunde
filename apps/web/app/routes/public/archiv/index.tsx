import { FixedDigits, cx } from "@tipprunde/ui";

import { AppLink } from "#/components/app-link.tsx";
import { useCurrentUser } from "#/components/use-current-user.ts";
import { getArchivChampionshipList, getEwigeTabelle } from "#/lib/archiv.server.ts";
import { formatPoints } from "#/lib/utils.ts";

import type { Route } from "./+types/index";
import { TournamentList } from "./_tournament-list.tsx";

export async function loader() {
  const [championships, entries] = await Promise.all([
    getArchivChampionshipList(),
    getEwigeTabelle(),
  ]);

  return { championships, entries };
}

export default function Archiv({ loaderData }: Route.ComponentProps) {
  const { championships, entries } = loaderData;
  const currentUserId = useCurrentUser()?.id;

  return (
    <div className="mx-auto w-full max-w-4xl py-8">
      <title>Archiv · runde.tips</title>
      <div className="mb-10 flex flex-col items-center gap-2">
        <h1 className="page-title page-title-rule text-4xl">Archiv</h1>
      </div>

      <div className="xs:px-6 flex flex-col gap-10 px-4">
        <section>
          <h2 className="text-muted mb-3 text-xs font-medium tracking-wide uppercase">
            Turniere und Sieger
          </h2>
          {championships.length === 0 ? (
            <p className="text-subtle text-base">Noch keine Turniere.</p>
          ) : (
            <TournamentList championships={championships} />
          )}
        </section>

        {/* The player page's back link lands here; scroll-mt clears the
            sticky header. Full-bleed below xs, like the ranking tables: the
            16px the page adds on each side is what the linked names need at
            360px. Heading and outer cells sit 8px in, so the heading lines
            up with the "Pl." column. */}
        <section
          id="ewige-tabelle"
          className="xs:mx-0 -mx-4 scroll-mt-[calc(var(--sticky-top)+1.5rem)]"
        >
          <h2
            id="ewige-tabelle-titel"
            className="text-muted xs:px-0 mb-3 px-2 text-xs font-medium tracking-wide uppercase"
          >
            Ewige Tabelle
          </h2>
          {entries.length === 0 ? (
            <p className="text-subtle xs:px-0 px-2 text-base">Keine Daten.</p>
          ) : (
            // From xs up 12px wider than the text on each side, so the
            // reader's own highlighted row does not end flush with its digits.
            <div className="xs:-mx-3 overflow-x-auto">
              <table aria-labelledby="ewige-tabelle-titel" className="w-full text-base">
                <thead>
                  <tr className="bg-surface-raised text-muted border-subtle border-b text-xs tracking-wide uppercase">
                    <th className="xs:px-3 xs:py-2.5 w-px px-2 py-2 text-right font-medium">
                      {/* The header, not the one- or two-digit ranks, sets
                          this column's width — shortened like the Kicker does. */}
                      <span className="xs:hidden">Pl.</span>
                      <span className="xs:inline hidden">Platz</span>
                    </th>
                    <th className="xs:pl-3 xs:py-2.5 py-2 pl-2 text-left font-medium">Spieler</th>
                    <th className="xs:px-3 xs:py-2.5 w-px px-2 py-2 text-center font-medium">
                      Turniere
                    </th>
                    <th className="xs:px-3 xs:py-2.5 w-px px-2 py-2 text-center font-medium">
                      Siege
                    </th>
                    <th className="xs:px-3 xs:py-2.5 w-px px-2 py-2 text-right font-medium">
                      <span className="xs:hidden">Pkt</span>
                      <span className="xs:inline hidden">Punkte</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, i) => {
                    const sharesRankAbove = i > 0 && entries[i - 1].rank === entry.rank;
                    return (
                      <tr
                        key={entry.userId}
                        className={cx(
                          "border-subtle border-b last:border-b-0",
                          entry.userId === currentUserId && "own-row",
                        )}
                      >
                        {/* Same display digits and podium colors as the ranking table. */}
                        <td
                          className={cx(
                            "font-display xs:px-3 w-px py-2 pr-2 pl-2 text-right text-xl leading-none",
                            entry.rank <= 3 ? "text-brand" : "text-subtle",
                          )}
                        >
                          {sharesRankAbove ? "" : <FixedDigits value={entry.rank} />}
                        </td>
                        <td
                          className={cx(
                            "xs:pl-3 py-2 pl-2",
                            entry.userId === currentUserId && "font-medium",
                          )}
                        >
                          <AppLink href={`/archiv/spieler/${entry.slug}`}>{entry.name}</AppLink>
                        </td>
                        <td className="text-subtle xs:px-3 w-px px-2 py-2 text-center tabular-nums">
                          {entry.played}
                        </td>
                        <td className="text-subtle xs:px-3 w-px px-2 py-2 text-center tabular-nums">
                          {entry.wins > 0 ? entry.wins : ""}
                        </td>
                        <td className="font-display xs:px-3 w-px py-2 pr-2 pl-2 text-right text-xl leading-none">
                          <FixedDigits value={formatPoints(entry.totalPoints)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
