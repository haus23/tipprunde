import { FixedDigits, cx } from "@tipprunde/ui";
import { CalendarIcon, StarIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Dialog, OverlayArrow, Popover } from "react-aria-components";
import { useFetcher } from "react-router";

import { AppLink } from "#/components/app-link.tsx";
import { CellFlag } from "#/components/cell-flag.tsx";
import { useScopedPath } from "#/components/championship-scope.tsx";
import { useCurrentUser } from "#/components/use-current-user.ts";
import type { RankedPlayer } from "#/lib/ranking.server.ts";
import type { MatchdayTip } from "#/lib/spiele.server.ts";
import { formatPoints } from "#/lib/utils.ts";

export function RankingTable({
  ranking,
  showExtras,
  isOngoing,
  championshipId,
}: {
  ranking: RankedPlayer[];
  showExtras: boolean;
  isOngoing: boolean;
  /** Only needed while isOngoing — the matchday popover's own fetch. */
  championshipId?: number;
}) {
  const scoped = useScopedPath();
  const currentUserId = useCurrentUser()?.id;
  const showTotal = showExtras;
  // Own scroller: below ~340px the columns do not fit, and then only the
  // table scrolls sideways instead of the whole page.
  return (
    <div className="overflow-x-auto">
      <table
        aria-label={isOngoing ? "Aktuelle Tabelle" : "Abschlusstabelle"}
        className="w-full border-collapse text-base"
      >
        <thead>
          <tr className="bg-surface-raised text-muted text-xs tracking-wide uppercase">
            <th className="border-subtle xs:px-3 xs:py-2.5 w-px border-b px-2 py-2 text-right font-medium">
              {/* "Pl." below xs, as in the Ewige Tabelle — the header, not the
                  ranks, sets this column's width. */}
              <span className="xs:hidden">Pl.</span>
              <span className="xs:inline hidden">Platz</span>
            </th>
            <th className="border-subtle xs:px-3 xs:py-2.5 border-b px-2 py-2 text-left font-medium">
              Spieler
            </th>
            {showExtras && (
              <th className="border-subtle xs:px-3 xs:py-2.5 w-px border-b px-2 py-2 text-center font-medium">
                <AppLink href={scoped("/zusatzfragen")}>
                  <span className="xs:inline-flex hidden items-baseline gap-1">
                    <StarIcon className="relative top-[0.1em] size-3.5 shrink-0" />
                    Zusatzpunkte
                  </span>
                  <span className="xs:hidden">Zusatz</span>
                </AppLink>
              </th>
            )}
            <th className="border-subtle xs:px-3 xs:py-2.5 w-px border-b px-2 py-2 text-center font-medium">
              {showTotal ? (
                <>
                  <span className="xs:inline hidden">Gesamtpunkte</span>
                  <span className="xs:hidden">Gesamt</span>
                </>
              ) : (
                // Same short form as the Ewige Tabelle below xs.
                <>
                  <span className="xs:inline hidden">Punkte</span>
                  <span className="xs:hidden">Pkt</span>
                </>
              )}
            </th>
            {isOngoing && (
              <th aria-label="Aktuelle Tipps" className="border-subtle w-px border-b px-2 py-2" />
            )}
          </tr>
        </thead>
        <tbody>
          {ranking.map((entry, index) => {
            const isCurrentUser = currentUserId === entry.userId;
            const sharesRankAbove = index > 0 && ranking[index - 1].rank === entry.rank;
            return (
              <tr
                key={entry.userId}
                className={cx("border-subtle border-b last:border-0", isCurrentUser && "own-row")}
              >
                {/* Podium ranks in the accent color, the leader with a star — the
                  app's one bit of decoration inside a table. */}
                <td
                  className={cx(
                    "font-display xs:px-3 xs:py-3 px-2 py-2 text-right text-xl leading-none",
                    entry.rank <= 3 ? "text-brand" : "text-subtle",
                  )}
                >
                  {sharesRankAbove ? "" : <FixedDigits value={entry.rank} />}
                </td>
                <td className={cx("xs:px-3 xs:py-3 px-2 py-2", isCurrentUser && "font-medium")}>
                  <AppLink href={scoped(`/tipps/${entry.slug}`)}>{entry.name}</AppLink>
                  {entry.rank === 1 && (
                    <span aria-hidden="true" className="text-gold ml-1">
                      ★
                    </span>
                  )}
                </td>
                {showExtras && (
                  <td className="text-subtle xs:px-3 xs:py-3 px-2 py-2 text-center tabular-nums">
                    {entry.extraQuestionPoints > 0 ? formatPoints(entry.extraQuestionPoints) : "–"}
                  </td>
                )}
                <td className="font-display xs:px-3 xs:py-3 px-2 py-2 text-center text-xl leading-none">
                  <span className="relative inline-block">
                    <FixedDigits value={formatPoints(entry.total)} />
                    {entry.roundPoints !== null && (
                      <CellFlag
                        label={`Rundenpunkte: ${entry.roundPoints > 0 ? `+${entry.roundPoints}` : entry.roundPoints}`}
                        className="left-full ml-0.5"
                      />
                    )}
                  </span>
                </td>
                {isOngoing && (
                  <td className="xs:px-3 xs:py-3 py-2 pr-4">
                    <MatchdayButton
                      userId={entry.userId}
                      name={entry.name}
                      championshipId={championshipId!}
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function MatchdayButton({
  userId,
  name,
  championshipId,
}: {
  userId: number;
  name: string;
  championshipId: number;
}) {
  const scoped = useScopedPath();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLElement>(null);
  const fetcher = useFetcher<{ matches: MatchdayTip[] }>();

  useLayoutEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(ev: PointerEvent) {
      if (popoverRef.current?.contains(ev.target as Node)) return;
      if (buttonRef.current?.contains(ev.target as Node)) ev.stopPropagation();
      setIsOpen(false);
    }
    window.addEventListener("pointerdown", handleOutsideClick, { capture: true });
    return () => window.removeEventListener("pointerdown", handleOutsideClick, { capture: true });
  }, [isOpen]);

  // Load once, the first time the popover opens.
  useEffect(() => {
    if (isOpen && fetcher.state === "idle" && fetcher.data === undefined) {
      void fetcher.load(`/matchday-tips/${userId}?championshipId=${championshipId}`);
    }
  }, [isOpen, fetcher, userId]);

  const matches = fetcher.data?.matches ?? [];
  const isPending = fetcher.data === undefined;

  return (
    <>
      <Button
        ref={buttonRef}
        onPress={() => setIsOpen((v) => !v)}
        aria-label={`Aktuelle Tipps von ${name}`}
        className="text-subtle hover:text-app focus-visible:ring-accent cursor-default rounded-sm p-1 transition-colors outline-none focus-visible:ring-2"
      >
        <CalendarIcon size={13} />
      </Button>
      <Popover
        ref={popoverRef}
        triggerRef={buttonRef}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        isNonModal
        crossOffset={16}
        containerPadding={4}
        placement="bottom end"
        className="bg-surface border-strong shadow-popover relative min-w-64 rounded-lg border p-3 text-sm transition duration-150 ease-out data-entering:scale-95 data-entering:opacity-0 data-exiting:scale-95 data-exiting:opacity-0 data-[placement=bottom]:origin-top data-[placement=top]:origin-bottom"
      >
        <OverlayArrow className="group">
          <svg
            width={12}
            height={12}
            viewBox="0 0 12 12"
            className="block fill-(--background-color-surface) stroke-(--border-color-strong) stroke-1 group-data-[placement=bottom]:rotate-180"
          >
            <path d="M0 0 L6 6 L12 0" />
          </svg>
        </OverlayArrow>
        <Dialog aria-label={`Aktuelle Tipps von ${name}`} className="flex flex-col outline-none">
          {/* The ring, in the popover's own color, keeps the label clear of the
              points in the row it reaches into. */}
          <p className="text-subtle border-strong bg-surface absolute top-0 -translate-y-1/2 self-center rounded-sm border px-2 py-1 text-xs font-medium ring-3 ring-(color:--background-color-surface)">
            {name}
          </p>
          <table className="w-full text-xs" aria-busy={isPending}>
            <thead>
              <tr className="text-muted border-subtle border-b">
                <th scope="col" className="pr-3 pb-1.5 text-left font-medium">
                  Spiel
                </th>
                <th scope="col" className="px-2 pb-1.5 text-center font-medium">
                  Tipp
                </th>
                <th scope="col" className="pb-1.5 text-center font-medium">
                  Pkt
                </th>
              </tr>
            </thead>
            <tbody>
              {isPending ? (
                [1, 2, 3, 4].map((i) => (
                  <tr key={i} aria-label="Lädt" className="border-subtle border-b last:border-0">
                    <td aria-label="Lädt" className="py-1.5 pr-3">
                      <div
                        aria-hidden="true"
                        className="bg-surface-raised h-3 w-24 animate-pulse rounded-sm"
                      />
                    </td>
                    <td aria-label="Lädt" className="px-2 py-1.5">
                      <div
                        aria-hidden="true"
                        className="bg-surface-raised mx-auto h-3 w-6 animate-pulse rounded-sm"
                      />
                    </td>
                    <td aria-label="Lädt" className="py-1.5">
                      <div
                        aria-hidden="true"
                        className="bg-surface-raised mx-auto h-3 w-4 animate-pulse rounded-sm"
                      />
                    </td>
                  </tr>
                ))
              ) : matches.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-subtle pt-2 text-xs">
                    Keine aktuellen Spiele.
                  </td>
                </tr>
              ) : (
                matches.map((m) => (
                  <tr key={m.nr} className="border-subtle border-b last:border-0">
                    <td className="py-1.5 pr-3">
                      <AppLink href={scoped(`/spiele/${m.nr}`)}>{m.paarungShort}</AppLink>
                    </td>
                    <td className="px-2 py-1.5 text-center tabular-nums">
                      <span className="relative">
                        {m.tip ?? "–"}
                        {m.isFlagged && (
                          <StarIcon className="text-brand absolute top-1/2 -right-3.5 size-3 -translate-y-1/2 fill-current" />
                        )}
                      </span>
                    </td>
                    <td className="py-1.5 text-center tabular-nums">
                      <span className="relative">
                        {m.points !== null ? m.points : "–"}
                        {m.lowestSumBonus && !!m.points && (
                          <StarIcon className="text-brand absolute top-1/2 -right-3.5 size-3 -translate-y-1/2 fill-current" />
                        )}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Dialog>
      </Popover>
    </>
  );
}
