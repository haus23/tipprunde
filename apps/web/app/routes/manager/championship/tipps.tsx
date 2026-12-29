import { tips as tipsTable } from "@tipprunde/db/schema";
import { applyMatchRule, calcTipPoints, type TipRuleId } from "@tipprunde/domain/scoring";
import { Button, Card, CardContent, Checkbox, Label } from "@tipprunde/ui";
import { cx } from "@tipprunde/ui";
import { and, eq } from "drizzle-orm";
import { ChevronDownIcon, ClipboardIcon } from "lucide-react";
import { useRef, useState } from "react";
import {
  Button as RACButton,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  TextField,
} from "react-aria-components";
import { redirect, useFetcher, useNavigate } from "react-router";

import { championshipContext } from "#/lib/context.ts";
import { db } from "#/lib/db.server.ts";
import { isLocked } from "#/lib/lock.server.ts";
import { updateRanking } from "#/lib/ranking.server.ts";

import type { Route } from "./+types/tipps";
import { LockProvider, useLock } from "./_lock-provider.tsx";
import { RoundNavigator } from "./_round-navigator.tsx";

export const handle = { title: "Tipps" };

export async function loader({ params, context }: Route.LoaderArgs) {
  const championship = context.get(championshipContext);
  const requestedPlayerSlug = params.playerSlug ?? null;

  const [rounds, playerList, ruleset] = await Promise.all([
    db.query.rounds.findMany({
      where: { championshipId: championship.id },
      columns: { id: true, nr: true, completed: true },
      orderBy: { nr: "asc" },
    }),
    db.query.players.findMany({
      where: { championshipId: championship.id },
      with: { user: { columns: { id: true, slug: true, name: true } } },
    }),
    championship.rulesetId
      ? db.query.rulesets.findFirst({
          where: { id: championship.rulesetId },
          columns: { jokerRuleId: true },
        })
      : Promise.resolve(null),
  ]);

  const players = playerList.sort((a, b) => a.user.name.localeCompare(b.user.name));

  if (players.length === 0) {
    return {
      players,
      rounds,
      allMatches: [],
      jokerRuleId: null,
      defaultNr: null,
      currentPlayerSlug: null,
      slug: championship.slug,
      championshipName: championship.name,
      championshipCompleted: championship.completed,
    };
  }

  // Redirect to first player when param is missing or invalid
  const currentPlayer = requestedPlayerSlug
    ? players.find((p) => p.user.slug === requestedPlayerSlug)
    : null;

  if (!currentPlayer) {
    throw redirect(`/manager/${championship.slug}/tipps/${players[0].user!.slug}`);
  }

  if (rounds.length === 0) {
    return {
      players,
      rounds,
      allMatches: [],
      jokerRuleId: ruleset?.jokerRuleId ?? null,
      defaultNr: null,
      currentPlayerSlug: currentPlayer.user!.slug,
      slug: championship.slug,
      championshipName: championship.name,
      championshipCompleted: championship.completed,
    };
  }

  // Load all matches for the championship with this player's tips nested
  const roundIds = rounds.map((r) => r.id);
  const allMatches = await db.query.matches.findMany({
    where: { roundId: { in: roundIds } },
    columns: { id: true, nr: true, roundId: true },
    with: {
      hometeam: { columns: { name: true } },
      awayteam: { columns: { name: true } },
      tips: {
        where: { userId: currentPlayer.userId },
        columns: { tip: true, joker: true, extraJoker: true },
      },
    },
    orderBy: { nr: "asc" },
  });

  return {
    players,
    rounds,
    allMatches,
    jokerRuleId: ruleset?.jokerRuleId ?? null,
    defaultNr: rounds.at(-1)!.nr,
    currentPlayerSlug: currentPlayer.user!.slug,
    currentUserId: currentPlayer.userId,
    slug: championship.slug,
    championshipName: championship.name,
    championshipCompleted: championship.completed,
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const championship = context.get(championshipContext);
  const formData = await request.formData();

  if (formData.get("intent") === "update-tip") {
    const matchId = Number(formData.get("matchId"));
    const userId = Number(formData.get("userId"));

    if (!Number.isInteger(matchId) || matchId <= 0 || !Number.isInteger(userId) || userId <= 0) {
      return null;
    }

    const tip = (formData.get("tip") as string) || null;
    const joker = formData.get("joker") === "true";
    const extraJoker = formData.get("extraJoker") === "true";

    const [match, player, ruleset] = await Promise.all([
      db.query.matches.findFirst({
        where: { id: matchId },
        with: {
          round: { columns: { championshipId: true, isDoubleRound: true, completed: true } },
        },
      }),
      db.query.players.findFirst({
        where: { userId, championshipId: championship.id },
      }),
      championship.rulesetId
        ? db.query.rulesets.findFirst({
            where: { id: championship.rulesetId },
            columns: { tipRuleId: true },
          })
        : Promise.resolve(null),
    ]);

    if (!match || !match.round || match.round.championshipId !== championship.id || !player) {
      return { ok: false };
    }

    if (
      isLocked({
        championshipCompleted: championship.completed,
        roundCompleted: match.round.completed,
      })
    ) {
      return { ok: false, locked: true };
    }

    await db
      .insert(tipsTable)
      .values({ matchId, userId, tip, joker, extraJoker })
      .onConflictDoUpdate({
        target: [tipsTable.matchId, tipsTable.userId],
        set: { tip, joker, extraJoker },
      });

    const tipRuleId = ruleset?.tipRuleId as TipRuleId | undefined;

    if (match.result && tipRuleId) {
      const points = calcTipPoints(
        tip,
        match.result,
        tipRuleId,
        match.round.isDoubleRound,
        joker,
        extraJoker,
        match.excludedFromScoring,
      );
      await db
        .update(tipsTable)
        .set({ points })
        .where(and(eq(tipsTable.matchId, matchId), eq(tipsTable.userId, userId)));
      applyMatchRule();
      await updateRanking(championship.id);
    }
  }

  if (formData.get("intent") === "update-tips-bulk") {
    const userId = Number(formData.get("userId"));
    let entries: { matchId: number; tip: string; joker: boolean; extraJoker: boolean }[];
    try {
      entries = JSON.parse(formData.get("tips") as string);
    } catch {
      return { ok: false };
    }

    if (
      !Number.isInteger(userId) ||
      userId <= 0 ||
      !Array.isArray(entries) ||
      entries.length === 0
    ) {
      return { ok: false };
    }

    const [player, ruleset] = await Promise.all([
      db.query.players.findFirst({ where: { userId, championshipId: championship.id } }),
      championship.rulesetId
        ? db.query.rulesets.findFirst({
            where: { id: championship.rulesetId },
            columns: { tipRuleId: true },
          })
        : Promise.resolve(null),
    ]);

    if (!player) {
      return { ok: false };
    }

    const matchIds = entries
      .map((e) => Number(e.matchId))
      .filter((id) => Number.isInteger(id) && id > 0);
    const matchList = await db.query.matches.findMany({
      where: { id: { in: matchIds } },
      with: { round: { columns: { championshipId: true, isDoubleRound: true, completed: true } } },
    });
    const matchById = new Map(matchList.map((m) => [m.id, m]));

    const tipRuleId = ruleset?.tipRuleId as TipRuleId | undefined;
    let locked = false;
    let recompute = false;

    for (const entry of entries) {
      const matchId = Number(entry.matchId);
      const match = matchById.get(matchId);
      if (!match || !match.round || match.round.championshipId !== championship.id) continue;

      if (
        isLocked({
          championshipCompleted: championship.completed,
          roundCompleted: match.round.completed,
        })
      ) {
        locked = true;
        continue;
      }

      const tip = entry.tip || null;
      const joker = !!entry.joker;
      const extraJoker = !!entry.extraJoker;

      await db
        .insert(tipsTable)
        .values({ matchId, userId, tip, joker, extraJoker })
        .onConflictDoUpdate({
          target: [tipsTable.matchId, tipsTable.userId],
          set: { tip, joker, extraJoker },
        });

      if (match.result && tipRuleId) {
        const points = calcTipPoints(
          tip,
          match.result,
          tipRuleId,
          match.round.isDoubleRound,
          joker,
          extraJoker,
          match.excludedFromScoring,
        );
        await db
          .update(tipsTable)
          .set({ points })
          .where(and(eq(tipsTable.matchId, matchId), eq(tipsTable.userId, userId)));
        recompute = true;
      }
    }

    if (recompute) {
      applyMatchRule();
      await updateRanking(championship.id);
    }

    return { ok: !locked, locked: locked || undefined };
  }

  return { ok: true };
}

// --- Tip grid ---

const TIP_PATTERN = /^\d{1,2}:\d{1,2}$/;

// ".", "-", "_", "," and ";" all sit next to ":" on a German keyboard and
// show up as typos often enough to normalize, not just reject.
function normalizeTip(raw: string): string {
  return raw
    .replace(/\s+/g, "")
    .replace(/[-.,;_]/g, ":")
    .replace(/:+/g, ":");
}

/**
 * The checkbox itself is 20px, which is a small target for a finger. The
 * padding grows the hit area to 36x44 without touching the visual size; the
 * negative margin cancels it again for layout, so nothing moves. Not the full
 * 44 wide on purpose — the joker and extra-joker cells are 45px and 42px, and
 * two 44px targets side by side would start catching each other's taps.
 */
const jokerHitArea = "-mx-2 -my-3 px-2 py-3";

type TipEntry = { tip: string; joker: boolean; extraJoker: boolean; invalid?: boolean };

type TipMatch = {
  id: number;
  nr: number;
  hometeam: { name: string } | null;
  awayteam: { name: string } | null;
  tips: { tip: string | null; joker: boolean | null; extraJoker: boolean | null }[];
};

type TipGridProps = {
  matches: TipMatch[];
  currentUserId: number;
  jokerRuleId: string | null;
  jokerCount: number;
  roundJokerCount: number;
  currentRoundNr: number;
  vorrundeJokerCount: number;
  hasExtraJoker: boolean;
  extraJokerCount: number;
  roundExtraJokerCount: number;
};

function TipGrid({
  matches,
  currentUserId,
  jokerRuleId,
  jokerCount,
  roundJokerCount,
  currentRoundNr,
  vorrundeJokerCount,
  hasExtraJoker,
  extraJokerCount,
  roundExtraJokerCount,
}: TipGridProps) {
  // Only used for bulk paste — a single grid-wide action, so a shared fetcher
  // is safe here (per-row saves get their own fetcher in TipRow instead).
  const bulkFetcher = useFetcher();
  const { isDisabled: isLocked, isEntryLocked } = useLock();

  const lastSubmittedTipRef = useRef<Record<number, string>>(
    Object.fromEntries(matches.map((m) => [m.id, m.tips[0]?.tip ?? ""])),
  );

  const [tipEntries, setTipEntries] = useState<Record<number, TipEntry>>(() => {
    const entries: Record<number, TipEntry> = {};
    for (const match of matches) {
      const t = match.tips[0];
      if (t)
        entries[match.id] = {
          tip: t.tip ?? "",
          joker: t.joker ?? false,
          extraJoker: t.extraJoker ?? false,
        };
    }
    return entries;
  });

  function isJokerAllowed(matchId: number): boolean {
    if (tipEntries[matchId]?.extraJoker) return false;
    const currentlyChecked = tipEntries[matchId]?.joker ?? false;
    if (
      jokerRuleId === "einmal-pro-runde" ||
      jokerRuleId === "einmal-pro-runde-plus-zwei-zusatzjoker" ||
      jokerRuleId === "einmal-pro-runde-plus-ein-zusatzjoker-pro-runde"
    )
      return roundJokerCount === 0 || currentlyChecked;
    if (jokerRuleId === "zwei-pro-turnier") return jokerCount < 2 || currentlyChecked;
    if (jokerRuleId === "drei-joker-vorrunde-dann-einmal-pro-runde") {
      if (currentRoundNr <= 3) return vorrundeJokerCount < 3 || currentlyChecked;
      return roundJokerCount === 0 || currentlyChecked;
    }
    if (jokerRuleId === "zwei-joker-vorrunde-dann-einmal-pro-runde") {
      // The Vorrunde here is round 1 alone (not split across several rounds
      // like the WM's group stage), so the budget is simply that round's own
      // roundJokerCount — no cross-round pooling needed.
      if (currentRoundNr === 1) return roundJokerCount < 2 || currentlyChecked;
      return roundJokerCount === 0 || currentlyChecked;
    }
    return false;
  }

  function isExtraJokerAllowed(matchId: number): boolean {
    if (tipEntries[matchId]?.joker) return false;
    const currentlyChecked = tipEntries[matchId]?.extraJoker ?? false;
    if (jokerRuleId === "einmal-pro-runde-plus-ein-zusatzjoker-pro-runde")
      return roundExtraJokerCount === 0 || currentlyChecked;
    return extraJokerCount < 2 || currentlyChecked;
  }

  function getTip(matchId: number): TipEntry {
    return tipEntries[matchId] ?? { tip: "", joker: false, extraJoker: false };
  }

  function updateTip(matchId: number, update: Partial<TipEntry>) {
    setTipEntries((prev) => ({ ...prev, [matchId]: { ...getTip(matchId), ...update } }));
  }

  function applyPastedTips(text: string, startMatchId: number) {
    const startIndex = matches.findIndex((m) => m.id === startMatchId);
    if (startIndex === -1) return;

    const newEntries: Record<number, TipEntry> = {};
    const toSave: { matchId: number; tip: string; joker: boolean; extraJoker: boolean }[] = [];

    text
      .trimEnd()
      .split(/\r?\n/)
      .slice(0, matches.length - startIndex)
      .forEach((raw, offset) => {
        const match = matches[startIndex + offset];
        const trimmed = raw.trim();
        const normalized = trimmed ? normalizeTip(trimmed) : "";
        const isValid = normalized !== "" && TIP_PATTERN.test(normalized);
        const joker = getTip(match.id).joker;
        const extraJoker = getTip(match.id).extraJoker;

        newEntries[match.id] = {
          tip: normalized,
          joker,
          extraJoker,
          invalid: normalized !== "" && !isValid,
        };

        if (
          (isValid || normalized === "") &&
          normalized !== lastSubmittedTipRef.current[match.id]
        ) {
          lastSubmittedTipRef.current[match.id] = normalized;
          toSave.push({ matchId: match.id, tip: normalized, joker, extraJoker });
        }
      });

    setTipEntries((prev) => ({ ...prev, ...newEntries }));

    if (toSave.length > 0) {
      void bulkFetcher.submit(
        { intent: "update-tips-bulk", userId: String(currentUserId), tips: JSON.stringify(toSave) },
        { method: "post" },
      );
    }
  }

  // The button is a shortcut on top of plain Ctrl+V (`onPaste` below), which
  // works everywhere — reading the clipboard from a button
  // (`navigator.clipboard.readText`) reached Firefox only in 2024.
  async function handleClipboardPaste() {
    const text = await navigator.clipboard.readText();
    if (!text.trim() || matches.length === 0) return;
    applyPastedTips(text, matches[0].id);
  }

  if (matches.length === 0) {
    return <p className="text-subtle text-center text-sm">Noch keine Spiele in dieser Runde.</p>;
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-subtle border-b">
          <th className="text-muted pr-2 pb-3 text-right font-medium">#</th>
          <th className="text-muted px-2 pb-3 text-left font-medium">Spiel</th>
          <th className="text-muted px-2 pb-3 text-center font-medium">
            <div className="flex items-center justify-center">
              <span>Tipp</span>
              <Button
                intent="ghost"
                size="icon"
                onPress={() => void handleClipboardPaste()}
                isDisabled={isLocked}
                aria-label="Tipps aus Zwischenablage einfügen"
                className="mx-0 -my-1.5 p-1.5"
              >
                <ClipboardIcon className="size-3.5" />
              </Button>
            </div>
          </th>
          <th className="text-muted pb-3 pl-2 text-center font-medium">Joker</th>
          {hasExtraJoker && <th className="text-muted pb-3 pl-2 text-center font-medium">Extra</th>}
        </tr>
      </thead>
      <tbody>
        {matches.map((match) => (
          <TipRow
            key={match.id}
            match={match}
            entry={getTip(match.id)}
            currentUserId={currentUserId}
            hasExtraJoker={hasExtraJoker}
            isEntryLocked={isEntryLocked}
            isJokerAllowed={isJokerAllowed(match.id)}
            isExtraJokerAllowed={isExtraJokerAllowed(match.id)}
            onUpdateTip={(update) => updateTip(match.id, update)}
            onMultilinePaste={(text) => applyPastedTips(text, match.id)}
            lastSubmittedTipRef={lastSubmittedTipRef}
          />
        ))}
      </tbody>
    </table>
  );
}

// Each row owns its own fetcher (keyed via useId() internally) so that
// editing one match's tip/joker can never abort another's in-flight save.
type TipRowProps = {
  match: TipMatch;
  entry: TipEntry;
  currentUserId: number;
  hasExtraJoker: boolean;
  isEntryLocked: boolean;
  isJokerAllowed: boolean;
  isExtraJokerAllowed: boolean;
  onUpdateTip: (update: Partial<TipEntry>) => void;
  onMultilinePaste: (text: string) => void;
  lastSubmittedTipRef: React.RefObject<Record<number, string>>;
};

function TipRow({
  match,
  entry,
  currentUserId,
  hasExtraJoker,
  isEntryLocked,
  isJokerAllowed,
  isExtraJokerAllowed,
  onUpdateTip,
  onMultilinePaste,
  lastSubmittedTipRef,
}: TipRowProps) {
  const fetcher = useFetcher();

  function saveTip(update: TipEntry) {
    void fetcher.submit(
      {
        intent: "update-tip",
        matchId: String(match.id),
        userId: String(currentUserId),
        tip: update.tip,
        joker: String(update.joker),
        extraJoker: String(update.extraJoker),
      },
      { method: "post" },
    );
  }

  function handleBlur() {
    const raw = entry.tip.trim();

    if (!raw) {
      onUpdateTip({ tip: "", invalid: false });
      if (lastSubmittedTipRef.current[match.id] !== "") {
        lastSubmittedTipRef.current[match.id] = "";
        saveTip({ ...entry, tip: "" });
      }
      return;
    }

    const normalized = normalizeTip(raw);
    const isValid = TIP_PATTERN.test(normalized);
    onUpdateTip({ tip: normalized, invalid: !isValid });

    if (isValid && normalized !== lastSubmittedTipRef.current[match.id]) {
      lastSubmittedTipRef.current[match.id] = normalized;
      saveTip({ ...entry, tip: normalized });
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text");
    if (text.trimEnd().split(/\r?\n/).length <= 1) return; // single value — let native paste + onBlur handle it
    e.preventDefault();
    onMultilinePaste(text);
  }

  return (
    <tr className="border-subtle border-b last:border-0">
      <td className="text-muted py-3 pr-2 text-right tabular-nums">{match.nr}</td>
      <td className="px-2 py-3">
        {match.hometeam?.name ?? "?"} – {match.awayteam?.name ?? "?"}
      </td>
      <td className="px-2 py-3 text-center">
        <TextField
          aria-label={`Tipp für Spiel ${match.nr}`}
          value={entry.tip}
          onChange={(v) => onUpdateTip({ tip: v, invalid: false })}
          onBlur={handleBlur}
          isInvalid={entry.invalid}
          className="inline-flex"
        >
          <Input
            onPaste={handlePaste}
            className={cx(
              "border-strong w-12 rounded-sm border px-2 py-1 text-sm text-center outline-none focus:ring-2 focus:ring-accent",
              entry.invalid
                ? "bg-error border-error focus:ring-error dark:bg-surface dark:text-error"
                : "bg-surface",
            )}
          />
        </TextField>
      </td>
      <td className="py-3 pl-2 text-center">
        <Checkbox
          className={jokerHitArea}
          isSelected={entry.joker}
          isDisabled={isEntryLocked || !isJokerAllowed}
          onChange={(checked) => {
            const updated = { ...entry, joker: checked };
            onUpdateTip({ joker: checked });
            saveTip(updated);
          }}
          aria-label={`Joker für Spiel ${match.nr}`}
        />
      </td>
      {hasExtraJoker && (
        <td className="py-3 pl-2 text-center">
          <Checkbox
            className={jokerHitArea}
            isSelected={entry.extraJoker}
            isDisabled={isEntryLocked || !isExtraJokerAllowed}
            onChange={(checked) => {
              const updated = { ...entry, extraJoker: checked };
              onUpdateTip({ extraJoker: checked });
              saveTip(updated);
            }}
            aria-label={`Extra-Joker für Spiel ${match.nr}`}
          />
        </td>
      )}
    </tr>
  );
}

// --- Page ---

export default function Tipps({ loaderData }: Route.ComponentProps) {
  const {
    players,
    rounds,
    allMatches,
    jokerRuleId,
    defaultNr,
    currentPlayerSlug,
    currentUserId,
    slug,
    championshipName,
    championshipCompleted,
  } = loaderData;
  const navigate = useNavigate();
  const [currentNr, setCurrentNr] = useState(defaultNr ?? 0);

  if (players.length === 0) {
    return (
      <div className="space-y-6">
        <title>{`Tipps | ${championshipName}`}</title>
        <div className="mb-6 flex min-h-9 items-center" />
        <p className="text-subtle text-center text-sm">Noch keine Spieler im Turnier.</p>
      </div>
    );
  }

  if (rounds.length === 0) {
    return (
      <div className="space-y-6">
        <title>{`Tipps | ${championshipName}`}</title>
        <div className="mb-6 flex min-h-9 items-center" />
        <p className="text-subtle text-center text-sm">Noch keine Spiele angelegt.</p>
      </div>
    );
  }

  const currentRound = rounds.find((r) => r.nr === currentNr);
  const currentMatches = allMatches.filter((m) => m.roundId === currentRound?.id);

  // Joker counts derived from server-confirmed data (allMatches)
  const hasExtraJoker =
    jokerRuleId === "einmal-pro-runde-plus-zwei-zusatzjoker" ||
    jokerRuleId === "einmal-pro-runde-plus-ein-zusatzjoker-pro-runde";
  const jokerCount = allMatches.filter((m) => m.tips[0]?.joker).length;
  const roundJokerCount = currentMatches.filter((m) => m.tips[0]?.joker).length;
  const extraJokerCount = allMatches.filter((m) => m.tips[0]?.extraJoker).length;
  const roundExtraJokerCount = currentMatches.filter((m) => m.tips[0]?.extraJoker).length;
  // "drei-joker-vorrunde-dann-einmal-pro-runde" pools its budget across the
  // first three rounds (the WM group stage) rather than per round.
  const vorrundeRoundIds = new Set(rounds.filter((r) => r.nr <= 3).map((r) => r.id));
  const vorrundeJokerCount = allMatches.filter(
    (m) => vorrundeRoundIds.has(m.roundId) && m.tips[0]?.joker,
  ).length;

  return (
    <div className="space-y-6">
      <title>{`Tipps | ${championshipName}`}</title>
      <div className="mb-6 flex min-h-9 items-center">
        <RoundNavigator
          currentNr={currentNr}
          totalRounds={rounds.length}
          onNavigate={setCurrentNr}
        />
      </div>

      <Card>
        <CardContent>
          <Select
            aria-label="Spieler auswählen"
            value={currentPlayerSlug}
            onChange={(v) => v !== null && void navigate(`/manager/${slug}/tipps/${v}`)}
            className="flex flex-col gap-1.5"
          >
            <Label>Spieler</Label>
            <RACButton
              className={cx(
                "border-strong bg-surface flex w-full items-center justify-between rounded-sm border px-3 py-1.5 text-sm outline-none",
                "hover:bg-nav-active",
                "data-focused:ring-2 data-focused:ring-accent",
              )}
            >
              <SelectValue />
              <ChevronDownIcon className="text-muted size-4 shrink-0" />
            </RACButton>
            <Popover className="bg-surface-raised border-strong w-(--trigger-width) rounded-sm border shadow-lg outline-none">
              <ListBox items={players} className="max-h-72 overflow-y-auto p-1 outline-none">
                {(player) => (
                  <ListBoxItem
                    id={player.user.slug}
                    textValue={player.user.name}
                    className={cx(
                      "cursor-pointer rounded-sm px-2.5 py-1.5 text-sm outline-none",
                      "hover:bg-nav-active data-focused:bg-nav-active data-selected:bg-accent-subtle",
                    )}
                  >
                    {player.user.name}
                  </ListBoxItem>
                )}
              </ListBox>
            </Popover>
          </Select>
        </CardContent>
      </Card>

      <LockProvider
        isChampionshipClosed={championshipCompleted}
        isRoundClosed={currentRound?.completed ?? false}
      >
        <Card>
          <CardContent>
            <TipGrid
              key={`${currentPlayerSlug}-${currentNr}`}
              matches={currentMatches}
              currentUserId={currentUserId!}
              jokerRuleId={jokerRuleId}
              jokerCount={jokerCount}
              roundJokerCount={roundJokerCount}
              currentRoundNr={currentRound?.nr ?? 0}
              vorrundeJokerCount={vorrundeJokerCount}
              hasExtraJoker={hasExtraJoker}
              extraJokerCount={extraJokerCount}
              roundExtraJokerCount={roundExtraJokerCount}
            />
          </CardContent>
        </Card>
      </LockProvider>
    </div>
  );
}
