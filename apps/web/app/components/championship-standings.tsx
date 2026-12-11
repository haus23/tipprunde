import { FixedDigits, cx } from "@tipprunde/ui";
import { useId } from "react";

import { AppLink } from "#/components/app-link.tsx";
import { useScopedPath } from "#/components/championship-scope.tsx";
import { SectionHeading } from "#/components/section-heading.tsx";
import { SectionLink } from "#/components/section-link.tsx";
import { useCurrentUser } from "#/components/use-current-user.ts";
import type { RankedPlayer } from "#/lib/ranking.server.ts";
import { formatPoints } from "#/lib/utils.ts";

export function ChampionshipStandings({
  ranking,
  completed,
}: {
  ranking: RankedPlayer[];
  completed: boolean;
}) {
  const scoped = useScopedPath();
  const userId = useCurrentUser()?.id;
  const headingId = useId();
  const top3 = ranking.slice(0, 3);
  const userEntry = userId !== undefined ? ranking.find((e) => e.userId === userId) : undefined;
  const userBelowTop3 =
    userEntry && !top3.some((e) => e.userId === userEntry.userId) ? userEntry : undefined;
  const hasGap = userBelowTop3 ? ranking.indexOf(userBelowTop3) > 3 : false;

  return (
    <section className="flex flex-col">
      <SectionHeading id={headingId}>
        {completed ? "Abschlusstabelle" : "Aktuelle Tabelle"}
      </SectionHeading>
      <table aria-labelledby={headingId} className="w-full text-base">
        {/* The outer cells sit 8px in, so the highlighted row of the reader does
            not end flush with its digits. */}
        {/* No visible header — three rows read fine without one — but the
            columns still get names for screen readers. The row collapses to
            nothing: the cells hold only visually hidden text. */}
        <thead>
          <tr>
            <th scope="col" className="p-0">
              <span className="sr-only">Platz</span>
            </th>
            <th scope="col" className="p-0">
              <span className="sr-only">Spieler</span>
            </th>
            <th scope="col" className="p-0">
              <span className="sr-only">Punkte</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {top3.map((entry, index) => {
            const sharesRankAbove = index > 0 && top3[index - 1].rank === entry.rank;
            const isUser = userId === entry.userId;
            return (
              <tr
                key={entry.userId}
                className={cx(
                  "border-subtle border-b last:border-b-0",
                  isUser && "bg-accent-subtle",
                )}
              >
                {/* Every row here is a podium place — accent color throughout,
                    the leader with a star. */}
                <td className="font-display text-accent w-px py-2 pr-3 pl-2 text-right text-xl leading-none">
                  {sharesRankAbove ? "" : <FixedDigits value={entry.rank} />}
                </td>
                <td className={cx("py-2", isUser && "font-medium")}>
                  <AppLink href={scoped(`/tipps/${entry.slug}`)}>{entry.name}</AppLink>
                  {entry.rank === 1 && (
                    <span aria-hidden="true" className="text-gold ml-1">
                      ★
                    </span>
                  )}
                </td>
                <td className="font-display py-2 pr-2 text-right text-xl leading-none">
                  <FixedDigits value={formatPoints(entry.total)} />
                </td>
              </tr>
            );
          })}
        </tbody>
        {userBelowTop3 && (
          <tbody>
            {hasGap && (
              <tr>
                <td colSpan={3} className="text-subtle py-1 text-center text-xs">
                  ⋮
                </td>
              </tr>
            )}
            <tr className="border-subtle bg-accent-subtle border-t">
              <td className="font-display text-subtle w-px py-2 pr-3 pl-2 text-right text-xl leading-none">
                <FixedDigits value={userBelowTop3.rank} />
              </td>
              <td className="py-2 font-medium">
                <AppLink href={scoped(`/tipps/${userBelowTop3.slug}`)}>
                  {userBelowTop3.name}
                </AppLink>
              </td>
              <td className="font-display py-2 pr-2 text-right text-xl leading-none">
                <FixedDigits value={formatPoints(userBelowTop3.total)} />
              </td>
            </tr>
          </tbody>
        )}
      </table>
      <div className="mt-3 flex justify-end">
        <SectionLink to={scoped("/")}>Vollständige Tabelle →</SectionLink>
      </div>
    </section>
  );
}
