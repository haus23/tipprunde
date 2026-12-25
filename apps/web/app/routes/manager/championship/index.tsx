import {
  championships,
  players as playersTable,
  rounds as roundsTable,
} from "@tipprunde/db/schema";
import { isRoundCompletable, type RoundRuleId } from "@tipprunde/domain/scoring";
import { Button, Card, CardContent } from "@tipprunde/ui";
import { cx } from "@tipprunde/ui";
import { and, eq, max } from "drizzle-orm";
import { CalendarIcon, ClockIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button as AriaButton, SwitchButton, SwitchField } from "react-aria-components";
import { Link, useFetcher } from "react-router";
import * as v from "valibot";

import { championshipContext } from "#/lib/context.ts";
import { db } from "#/lib/db.server.ts";
import { isLocked } from "#/lib/lock.server.ts";
import { updateRanking } from "#/lib/ranking.server.ts";
import { applyRoundRule } from "#/lib/round.server.ts";
import { formatDateTime, sortGerman } from "#/lib/utils.ts";

import type { Route } from "./+types/index";
import { LockProvider, useLock } from "./_lock-provider.tsx";
import { MitspielerCard } from "./_mitspieler-card.tsx";
import { RoundStartDialog } from "./_round-start-dialog.tsx";
import { RundeDialog } from "./_runde-dialog.tsx";

export const handle = { title: "Übersicht" };

const flagField = v.picklist(["published", "completed", "extraQuestionPointsPublished"]);
type FlagField = v.InferOutput<typeof flagField>;

const roundFlagField = v.picklist(["published", "tipsPublished"]);
type RoundFlagField = v.InferOutput<typeof roundFlagField>;

export async function loader({ context }: Route.LoaderArgs) {
  const championship = context.get(championshipContext);
  const [ruleset, roundList, playerList, allUsers] = await Promise.all([
    db.query.rulesets.findFirst({
      where: { id: championship.rulesetId },
      columns: { extraQuestionRuleId: true, roundRuleId: true },
    }),
    db.query.rounds.findMany({
      where: { championshipId: championship.id },
      columns: {
        id: true,
        nr: true,
        published: true,
        tipsPublished: true,
        completed: true,
        startsAt: true,
      },
      orderBy: { nr: "asc" },
    }),
    db.query.players.findMany({
      where: { championshipId: championship.id },
      columns: { userId: true },
      orderBy: { id: "asc" },
    }),
    db.query.users.findMany({
      columns: { id: true, name: true, slug: true },
    }),
  ]);
  // Judged here, on the server's clock, so the switch lock and the action's
  // guard agree. ISO strings in UTC compare correctly as plain strings.
  const now = new Date().toISOString();
  return {
    championship,
    hasExtraQuestions: ruleset?.extraQuestionRuleId === "mit-zusatzfragen",
    // Per-round: isRoundCompletable(roundRuleId, round.nr) decides whether
    // the round needs the "Abgeschlossen" toggle — some round rules only
    // reach later rounds (e.g. "...-ab-runde-3"), not the whole championship.
    roundRuleId: ruleset?.roundRuleId as RoundRuleId | undefined,
    roundList: roundList.map((r) => ({
      ...r,
      isBeforeStart: r.startsAt !== null && r.startsAt > now,
    })),
    playerUserIds: playerList.map((p) => p.userId),
    allUsers: sortGerman(allUsers, (u) => u.name),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const championship = context.get(championshipContext);
  const formData = await request.formData();
  const intent = formData.get("intent");

  // Completed championship locks all round- and player-management. The
  // championship flag toggle is handled separately below (the `completed`
  // switch must stay operable to unlock).
  const locked = isLocked({ championshipCompleted: championship.completed });
  const dataIntents = [
    "create-round",
    "toggle-round-flag",
    "toggle-round-completed",
    "set-round-start",
    "add-player",
    "remove-player",
  ];
  if (locked && typeof intent === "string" && dataIntents.includes(intent)) {
    return null;
  }

  if (intent === "create-round") {
    const result = await db
      .select({ maxNr: max(roundsTable.nr) })
      .from(roundsTable)
      .where(eq(roundsTable.championshipId, championship.id));
    const nextNr = (result[0]?.maxNr ?? 0) + 1;
    await db.insert(roundsTable).values({ championshipId: championship.id, nr: nextNr });
    return null;
  }

  if (intent === "toggle-round-flag") {
    const roundId = Number(formData.get("roundId"));
    const field = v.parse(roundFlagField, formData.get("field"));
    const value = formData.get("value") === "true";
    // Players tip themselves until the start; tips made public before it
    // could simply be copied. Without a start nothing changes.
    if (field === "tipsPublished" && value) {
      const round = await db.query.rounds.findFirst({
        where: { id: roundId, championshipId: championship.id },
        columns: { startsAt: true },
      });
      if (round?.startsAt && round.startsAt > new Date().toISOString()) return null;
    }
    await db
      .update(roundsTable)
      .set({ [field]: value })
      .where(eq(roundsTable.id, roundId));
    return null;
  }

  if (intent === "toggle-round-completed") {
    const roundId = Number(formData.get("roundId"));
    const value = formData.get("value") === "true";

    await applyRoundRule(roundId, { completed: value });

    await db
      .update(roundsTable)
      .set({ completed: value || false })
      .where(eq(roundsTable.id, roundId));

    await updateRanking(championship.id);

    return null;
  }

  if (intent === "set-round-start") {
    const roundId = Number(formData.get("roundId"));
    const rawValue = formData.get("startsAt");
    const raw = typeof rawValue === "string" ? rawValue : "";
    const round = await db.query.rounds.findFirst({
      where: { id: roundId, championshipId: championship.id },
      columns: { completed: true, tipsPublished: true },
    });
    if (!round || round.completed) {
      return { errors: { startsAt: ["Die Runde ist abgeschlossen."] } };
    }

    let startsAt: string | null = null;
    if (raw) {
      // DateTimeField submits "2026-11-21T15:30:00+01:00[Europe/Berlin]" —
      // without the bracketed zone it is an exact instant with offset.
      const date = new Date(raw.replace(/\[[^\]]*\]$/, ""));
      if (Number.isNaN(date.getTime())) {
        return { errors: { startsAt: ["Kein gültiger Zeitpunkt."] } };
      }
      // A future start with tips already public would reopen tipping while
      // everyone's tips are visible.
      if (round.tipsPublished && date > new Date()) {
        return {
          errors: {
            startsAt: [
              "Die Tipps sind schon öffentlich – ein Start in der Zukunft würde das Tippen wieder öffnen.",
            ],
          },
        };
      }
      startsAt = date.toISOString();
    }

    await db.update(roundsTable).set({ startsAt }).where(eq(roundsTable.id, roundId));
    return { ok: true as const };
  }

  if (intent === "add-player") {
    const userId = Number(formData.get("userId"));
    await db
      .insert(playersTable)
      .values({ championshipId: championship.id, userId, rank: 1, tipPoints: 0, total: 0 })
      .onConflictDoNothing();
    return null;
  }

  if (intent === "remove-player") {
    const userId = Number(formData.get("userId"));
    await db
      .delete(playersTable)
      .where(
        and(eq(playersTable.championshipId, championship.id), eq(playersTable.userId, userId)),
      );
    return null;
  }

  // Championship flag toggle. A completed championship freezes its data, but
  // two switches stay operable: `completed` itself (the unlock control) and
  // `published`, which is visibility only and deliberately depends on nothing
  // — see the switch block for the reasoning.
  const field = v.parse(flagField, formData.get("field"));
  const value = formData.get("value") === "true";
  if (locked && field !== "completed" && field !== "published") return null;
  await db
    .update(championships)
    .set({ [field]: value })
    .where(eq(championships.id, championship.id));
  if (field === "extraQuestionPointsPublished") {
    await updateRanking(championship.id);
  }
  return null;
}

// --- Championship flag switches ---

type FlagSwitchProps = {
  label: string;
  description: string;
  isSelected: boolean;
  onChange: (value: boolean) => void;
  isDisabled?: boolean;
};

function FlagSwitch({ label, description, isSelected, onChange, isDisabled }: FlagSwitchProps) {
  return (
    <SwitchField
      isSelected={isSelected}
      onChange={onChange}
      isDisabled={isDisabled}
      className="py-3"
    >
      <SwitchButton
        className={cx(
          "flex items-center gap-4",
          "data-disabled:opacity-50",
          "data-focus-visible:rounded-sm data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-accent",
        )}
      >
        {({ isSelected }) => (
          <>
            <div
              className={cx(
                "flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ease-out",
                isSelected ? "border-accent bg-accent" : "border-subtle bg-surface",
              )}
            >
              <div
                className={cx(
                  "ml-0.5 size-4 rounded-full transition-transform ease-out",
                  isSelected ? "translate-x-4 bg-surface" : "bg-control",
                )}
              />
            </div>
            <div>
              <div className="text-sm font-medium">{label}</div>
              <div className="text-subtle text-xs">{description}</div>
            </div>
          </>
        )}
      </SwitchButton>
    </SwitchField>
  );
}

// --- Compact round flag switches ---

type CompactSwitchProps = {
  label: string;
  isSelected: boolean;
  onChange: (value: boolean) => void;
  isDisabled?: boolean;
};

function CompactSwitch({ label, isSelected, onChange, isDisabled }: CompactSwitchProps) {
  return (
    <SwitchField isSelected={isSelected} onChange={onChange} isDisabled={isDisabled}>
      <SwitchButton
        className={cx(
          "flex items-center gap-1.5",
          "data-disabled:opacity-50",
          "data-focus-visible:rounded-sm data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-accent",
        )}
      >
        {({ isSelected }) => (
          <>
            <div
              className={cx(
                "flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ease-out",
                isSelected ? "border-accent bg-accent" : "border-subtle bg-surface",
              )}
            >
              <div
                className={cx(
                  "ml-0.5 size-3 rounded-full transition-transform ease-out",
                  isSelected ? "translate-x-3 bg-surface" : "bg-control",
                )}
              />
            </div>
            <span className={cx("text-xs", isSelected ? "text-app" : "text-muted")}>{label}</span>
          </>
        )}
      </SwitchButton>
    </SwitchField>
  );
}

// --- Round row ---

type Round = {
  id: number;
  nr: number;
  published: boolean;
  tipsPublished: boolean;
  completed: boolean | null;
  startsAt: string | null;
  isBeforeStart: boolean;
};

function RoundRow({ round, roundRuleId }: { round: Round; roundRuleId: RoundRuleId | undefined }) {
  const fetcher = useFetcher();
  const isPending = fetcher.state !== "idle";
  const [isStartOpen, setIsStartOpen] = useState(false);
  const { isDisabled: isChampionshipLocked } = useLock();
  const canComplete = isRoundCompletable(roundRuleId, round.nr);

  const pendingField = fetcher.formData?.get("field") as RoundFlagField | undefined;
  const pendingValue = fetcher.formData?.get("value") === "true";
  const pendingCompleted =
    fetcher.formData?.get("intent") === "toggle-round-completed"
      ? fetcher.formData?.get("value") === "true"
      : undefined;

  function getFlag(field: RoundFlagField, serverValue: boolean) {
    return pendingField === field ? pendingValue : serverValue;
  }

  function toggle(field: RoundFlagField, current: boolean) {
    void fetcher.submit(
      { intent: "toggle-round-flag", roundId: String(round.id), field, value: String(!current) },
      { method: "post" },
    );
  }

  function toggleCompleted(current: boolean) {
    void fetcher.submit(
      { intent: "toggle-round-completed", roundId: String(round.id), value: String(!current) },
      { method: "post" },
    );
  }

  const published = getFlag("published", round.published);
  const tipsPublished = getFlag("tipsPublished", round.tipsPublished);
  const completed = pendingCompleted ?? round.completed ?? false;

  // Dependency chain: published → tipsPublished → completed
  // Once completed, published and tipsPublished are locked
  const publishedDisabled = isChampionshipLocked || isPending || tipsPublished || completed;
  // Players tip until the start — tips made public before it could be copied.
  const tipsPublishedDisabled =
    isChampionshipLocked || isPending || !published || completed || round.isBeforeStart;
  const startDisabled = isChampionshipLocked || completed;
  const completedDisabled = isChampionshipLocked || isPending || !tipsPublished;

  return (
    <div className="flex items-start gap-4 py-3 sm:items-center">
      <span className="text-muted w-8 shrink-0 text-right text-sm tabular-nums">{round.nr}</span>
      <div className="flex flex-1 flex-col gap-2">
        {/* Three switches abreast need ~410px; below sm they stack instead of
          running off the right edge, which cut "Abgeschlossen" in half. */}
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
          <CompactSwitch
            label="Spiele öffentlich"
            isSelected={published}
            onChange={() => toggle("published", published)}
            isDisabled={publishedDisabled}
          />
          <CompactSwitch
            label="Tipps öffentlich"
            isSelected={tipsPublished}
            onChange={() => toggle("tipsPublished", tipsPublished)}
            isDisabled={tipsPublishedDisabled}
          />
          {canComplete && (
            <CompactSwitch
              label="Abgeschlossen"
              isSelected={completed}
              onChange={() => toggleCompleted(completed)}
              isDisabled={completedDisabled}
            />
          )}
        </div>
        {/* Its own line: beside three switches it would not fit once the
          sidebar takes its 208px. */}
        <AriaButton
          isDisabled={startDisabled}
          onPress={() => setIsStartOpen(true)}
          className={cx(
            "flex w-fit items-center gap-1.5 rounded-sm text-xs transition-colors",
            round.startsAt ? "text-app" : "text-muted",
            "data-hovered:text-accent data-disabled:opacity-50",
            "data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-accent",
          )}
        >
          <ClockIcon className="size-3.5 shrink-0" />
          {round.startsAt ? `Start: ${formatDateTime(round.startsAt)}` : "Start festlegen"}
        </AriaButton>
      </div>
      <RoundStartDialog
        isOpen={isStartOpen}
        onOpenChange={setIsStartOpen}
        roundId={round.id}
        roundNr={round.nr}
        startsAt={round.startsAt}
      />
      <Link
        to={`spiele/${round.nr}`}
        title={`Spiele der Runde ${round.nr}`}
        aria-label={`Spiele der Runde ${round.nr}`}
        className={cx(
          "text-muted rounded-sm p-1 transition-colors",
          "hover:bg-nav-active hover:text-app",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        )}
      >
        <CalendarIcon className="size-4" />
      </Link>
    </div>
  );
}

// --- Page ---

export default function ChampionshipIndex({ loaderData }: Route.ComponentProps) {
  const { championship, hasExtraQuestions, roundRuleId, roundList, playerUserIds, allUsers } =
    loaderData;

  const flagFetcher = useFetcher();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const isFlagPending = flagFetcher.state !== "idle";
  const nextNr = roundList.length > 0 ? Math.max(...roundList.map((r) => r.nr)) + 1 : 1;

  const pendingField = flagFetcher.formData?.get("field") as FlagField | undefined;
  const pendingValue = flagFetcher.formData?.get("value") === "true";

  function getFlag(field: FlagField, serverValue: boolean) {
    return pendingField === field ? pendingValue : serverValue;
  }

  function toggleFlag(field: FlagField, current: boolean) {
    void flagFetcher.submit({ field, value: String(!current) }, { method: "post" });
  }

  const published = getFlag("published", championship.published);
  const completed = getFlag("completed", championship.completed);
  const extraQuestionPointsPublished = getFlag(
    "extraQuestionPointsPublished",
    championship.extraQuestionPointsPublished,
  );

  // `published` is visibility and nothing else, so it hangs off nothing: a
  // legacy championship is entered and finished long before it should show up
  // on the front page, and the release is timed deliberately. It stays
  // togglable in both directions whether or not the championship is completed.
  //
  // One real dependency is left: a championship with extra questions cannot be
  // completed while their points are unpublished, because completing freezes
  // them. The same invariant is why the extra-points switch locks once
  // completed — otherwise the state it was completed under could be revoked
  // underneath it. Uncomplete first, then unpublish the points.
  const publishedDisabled = isFlagPending;
  const extraQuestionsDisabled = isFlagPending || completed;
  const completedDisabled = isFlagPending || (hasExtraQuestions && !extraQuestionPointsPublished);

  return (
    <div className="space-y-6">
      <title>{`Übersicht | ${championship.name}`}</title>

      {/* Turnier-Status */}
      <Card>
        <div className="border-subtle border-b px-6 py-4">
          <h2 className="text-sm font-semibold">Turnier-Status</h2>
        </div>
        <CardContent>
          <div className="divide-subtle divide-y">
            <FlagSwitch
              label="Veröffentlicht"
              description="Turnier ist auf dem Frontend sichtbar"
              isSelected={published}
              onChange={() => toggleFlag("published", published)}
              isDisabled={publishedDisabled}
            />
            {hasExtraQuestions && (
              <FlagSwitch
                label="Zusatzfragenpunkte veröffentlicht"
                description="Auswertung der Zusatzfragen ist auf dem Frontend sichtbar"
                isSelected={extraQuestionPointsPublished}
                onChange={() =>
                  toggleFlag("extraQuestionPointsPublished", extraQuestionPointsPublished)
                }
                isDisabled={extraQuestionsDisabled}
              />
            )}
            <FlagSwitch
              label="Abgeschlossen"
              description="Turnier ist beendet. Abschließen löst Neuberechnung aus"
              isSelected={completed}
              onChange={() => toggleFlag("completed", completed)}
              isDisabled={completedDisabled}
            />
          </div>
        </CardContent>
      </Card>

      {/* Runden */}
      <LockProvider isChampionshipClosed={championship.completed}>
        <Card>
          <div className="border-subtle flex items-center justify-between border-b px-6 py-4">
            <h2 className="text-sm font-semibold">Runden</h2>
            <Button
              size="sm"
              isDisabled={championship.completed}
              onPress={() => setIsCreateOpen(true)}
              className="gap-1.5 px-2.5 text-xs"
            >
              <PlusIcon className="size-3.5" />
              Neue Runde
            </Button>
          </div>
          <CardContent>
            {roundList.length === 0 ? (
              <p className="text-subtle py-4 text-center text-sm">Noch keine Runden angelegt.</p>
            ) : (
              <div className="divide-subtle divide-y">
                {roundList.map((round) => (
                  <RoundRow key={round.id} round={round} roundRuleId={roundRuleId} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </LockProvider>

      <RundeDialog isOpen={isCreateOpen} onOpenChange={setIsCreateOpen} nextNr={nextNr} />

      {/* key resets per-championship local state (enrolled set, filter) on switch */}
      <LockProvider isChampionshipClosed={championship.completed}>
        <MitspielerCard key={championship.id} playerUserIds={playerUserIds} allUsers={allUsers} />
      </LockProvider>
    </div>
  );
}
