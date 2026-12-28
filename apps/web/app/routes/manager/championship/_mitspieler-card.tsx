import { Button, Card, CardContent, Label } from "@tipprunde/ui";
import { cx } from "@tipprunde/ui";
import { UserPlusIcon, XIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { ComboBox, Input, ListBox, ListBoxItem, Popover, useFilter } from "react-aria-components";
import { useSubmit } from "react-router";

import { SpielerDialog } from "#/components/spieler-dialog.tsx";

import { useLock } from "./_lock-provider.tsx";

type User = {
  id: number;
  name: string;
  slug: string;
};

type MitspielerCardProps = {
  playerUserIds: number[];
  allUsers: User[];
};

const listBoxItemClass = cx(
  "cursor-pointer rounded-sm px-2.5 py-1.5 text-sm outline-none",
  "hover:bg-nav-active data-focused:bg-nav-active data-selected:bg-accent-subtle",
);

export function MitspielerCard({ playerUserIds: initialIds, allUsers }: MitspielerCardProps) {
  const { isChampionshipClosed, isBusy } = useLock();
  // useSubmit (not useFetcher) — each call gets its own anonymous fetcher key,
  // so adding/removing several players in quick succession never cancels an
  // earlier, still in-flight submission the way a single shared fetcher would.
  const submit = useSubmit();
  const { contains } = useFilter({ sensitivity: "base" });

  const [playerIds, setPlayerIds] = useState(() => new Set(initialIds));
  const [query, setQuery] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const userMap = useMemo(() => new Map(allUsers.map((u) => [u.id, u])), [allUsers]);

  // Enrolled players in insertion order (≈ player id asc), matching the loader's sort.
  const inChampionship = useMemo(
    () =>
      [...playerIds].flatMap((id) => {
        const u = userMap.get(id);
        return u ? [u] : [];
      }),
    [playerIds, userMap],
  );

  // Available pool (not yet enrolled); already name-sorted by the loader.
  const available = useMemo(
    () => allUsers.filter((u) => !playerIds.has(u.id)),
    [allUsers, playerIds],
  );

  function addPlayer(userId: number) {
    setPlayerIds((prev) => new Set([...prev, userId]));
    setQuery("");
    // Refocus once this specific add settles, so a season's worth of players
    // can be entered in quick succession without re-clicking the input.
    void submit(
      { intent: "add-player", userId: String(userId) },
      { method: "post", navigate: false },
    ).then(() => inputRef.current?.focus());
  }

  function removePlayer(userId: number) {
    setPlayerIds((prev) => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
    void submit(
      { intent: "remove-player", userId: String(userId) },
      { method: "post", navigate: false },
    );
  }

  return (
    <Card>
      <div className="border-subtle border-b px-6 py-4">
        <h2 className="text-sm font-semibold">Mitspieler</h2>
      </div>
      <CardContent>
        <div className="space-y-4">
          {!isChampionshipClosed && (
            <ComboBox
              value={null}
              onChange={(key) => key != null && addPlayer(Number(key))}
              inputValue={query}
              onInputChange={setQuery}
              defaultFilter={contains}
              isDisabled={isBusy}
              menuTrigger="focus"
              className="flex flex-col gap-1.5"
            >
              <Label>Spieler hinzufügen</Label>
              <div className="flex gap-2">
                <div
                  className={cx(
                    "flex flex-1 rounded-sm",
                    "focus-within:ring-2 focus-within:ring-accent/60",
                  )}
                >
                  <Input
                    ref={inputRef}
                    placeholder="Name eingeben ..."
                    className="border-strong bg-surface w-full rounded-sm border px-2.5 py-1.5 text-sm outline-none"
                  />
                </div>
                <Button
                  size="icon"
                  isDisabled={isBusy}
                  onPress={() => setIsCreateOpen(true)}
                  aria-label="Neuer Spieler"
                  // Filled, so the icon size's invisible hit area would show: as
                  // tall as the field instead (the row stretches it), and square.
                  className="m-0 w-8.5 shrink-0 p-0"
                >
                  <UserPlusIcon className="size-4" />
                </Button>
              </div>
              <Popover
                placement="top start"
                className="bg-surface-raised border-strong w-(--trigger-width) rounded-sm border shadow-lg outline-none"
              >
                <ListBox
                  items={available}
                  className="max-h-60 overflow-y-auto p-1 outline-none"
                  renderEmptyState={() => (
                    <p className="text-subtle px-2.5 py-1.5 text-sm">Keine Spieler gefunden.</p>
                  )}
                >
                  {(user: User) => (
                    <ListBoxItem id={user.id} textValue={user.name} className={listBoxItemClass}>
                      {user.name}
                    </ListBoxItem>
                  )}
                </ListBox>
              </Popover>
            </ComboBox>
          )}

          <div className="space-y-2">
            <p className="text-muted text-xs font-medium tracking-wide uppercase">
              Im Turnier ({inChampionship.length})
            </p>
            {inChampionship.length === 0 ? (
              <p className="text-subtle border-subtle rounded-sm border px-3 py-8 text-center text-sm">
                Noch keine Spieler im Turnier.
              </p>
            ) : (
              <ul className="border-subtle divide-subtle max-h-92 divide-y overflow-y-auto rounded-sm border">
                {inChampionship.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                  >
                    <span>{user.name}</span>
                    {!isChampionshipClosed && (
                      <Button
                        intent="ghost"
                        size="icon"
                        isDisabled={isBusy}
                        onPress={() => removePlayer(user.id)}
                        aria-label={`${user.name} entfernen`}
                      >
                        <XIcon className="size-4" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <SpielerDialog
          isOpen={isCreateOpen}
          onOpenChange={setIsCreateOpen}
          onSuccess={(user) => addPlayer(user.id)}
        />
      </CardContent>
    </Card>
  );
}
