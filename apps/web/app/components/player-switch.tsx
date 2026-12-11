import { CheckIcon, ChevronsUpDownIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import {
  Autocomplete,
  Button,
  Dialog,
  DialogTrigger,
  Input,
  Menu,
  MenuItem,
  Popover,
  SearchField,
} from "react-aria-components";
import { useNavigate } from "react-router";

import { centerInMenu } from "#/components/center-in-menu.ts";
import { useCurrentUser } from "#/components/use-current-user.ts";

interface Player {
  slug: string;
  name: string;
}

interface Props {
  players: Player[];
  currentSlug: string;
  /**
   * Where picking a player leads — their tips, their highlighted Verlauf
   * line, their Archiv page. The caller builds the path, so the switcher
   * works inside a championship scope and outside one alike.
   */
  hrefFor: (slug: string) => string;
  label?: string;
}

/** Diacritic-insensitive contains, so "mu" matches "Müller". */
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Vercel-style player switcher: a chevron-only button next to the player name
 * opens a command-palette popover (search field + filtered list). Self-contained
 * so the internals can later be swapped for a `cmdk`-based palette.
 */
export function PlayerSwitch({ players, currentSlug, hrefFor, label }: Props) {
  const navigate = useNavigate();
  const currentUser = useCurrentUser();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button
        aria-label={label ?? "Spieler wechseln"}
        className="text-subtle data-hovered:bg-nav-active data-hovered:text-app data-focus-visible:ring-accent flex size-7 items-center justify-center rounded-sm transition ease-out outline-none data-focus-visible:ring-2 data-pressed:scale-[0.97]"
      >
        <ChevronsUpDownIcon className="size-4" />
      </Button>
      <Popover
        placement="bottom start"
        offset={6}
        className="border-subtle bg-surface-raised shadow-popover flex w-64 origin-top flex-col overflow-hidden rounded-md border transition duration-150 ease-out data-entering:scale-95 data-entering:opacity-0 data-exiting:scale-95 data-exiting:opacity-0"
      >
        <Dialog aria-label="Spieler suchen" className="flex min-h-0 flex-1 flex-col outline-none">
          <Autocomplete
            filter={(textValue, inputValue) => normalize(textValue).includes(normalize(inputValue))}
          >
            <div className="border-subtle shrink-0 border-b p-2">
              <SearchField
                aria-label="Spieler suchen"
                autoFocus
                className="relative flex items-center"
              >
                <SearchIcon className="text-muted pointer-events-none absolute left-2.5 size-3.5" />
                <Input
                  placeholder="Spieler suchen …"
                  className="border-subtle bg-surface text-app placeholder:text-muted data-focused:ring-accent/60 w-full rounded-sm border py-1.5 pr-2 pl-8 text-sm transition ease-out outline-none data-focused:ring-2 [&::-webkit-search-cancel-button]:hidden"
                />
              </SearchField>
            </div>
            <Menu
              className="relative min-h-0 flex-1 overflow-auto p-1 outline-none"
              onAction={(key) => {
                setIsOpen(false);
                void navigate(hrefFor(String(key)), {
                  preventScrollReset: true,
                  state: { keepScroll: true },
                });
              }}
            >
              {players.map((p) => (
                <MenuItem
                  key={p.slug}
                  ref={p.slug === currentSlug ? centerInMenu : undefined}
                  id={p.slug}
                  textValue={p.name}
                  className="text-app data-focused:bg-nav-active relative flex cursor-default items-center rounded-sm py-1.5 pr-2.5 pl-8 text-sm outline-none select-none"
                >
                  {p.slug === currentSlug && (
                    <CheckIcon className="text-accent absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                  )}
                  {p.name}
                  {/* A word, not a color: the check mark already means "shown
                      right now" and the background "focused". */}
                  {p.slug === currentUser?.slug && (
                    <span className="text-subtle ml-auto pl-2 text-xs">Du</span>
                  )}
                </MenuItem>
              ))}
            </Menu>
          </Autocomplete>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
