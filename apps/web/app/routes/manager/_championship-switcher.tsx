import { Button } from "@tipprunde/ui";
import { ChevronsUpDownIcon } from "lucide-react";
import { use } from "react";

import { ChampionshipSwitcher as Switcher } from "#/components/championship-switcher.tsx";

type Championship = { slug: string; name: string };

type ChampionshipSwitcherProps = {
  current: Championship | null;
  championships: Promise<Championship[]>;
};

export function ChampionshipSwitcher({ current, championships }: ChampionshipSwitcherProps) {
  const championshipList = use(championships);

  if (!current) return <div className="flex-1" />;

  if (championshipList.length <= 1) {
    return (
      <div className="flex flex-1 items-center px-2">
        <span className="text-muted text-sm">{current.name}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center">
      <Switcher
        championships={championshipList.map((c) => ({ ...c, href: `/manager/${c.slug}` }))}
        currentSlug={current.slug}
        align="start"
      >
        <Button intent="ghost" className="gap-1.5 px-2 py-1.5">
          {current.name}
          <ChevronsUpDownIcon className="size-3.5 shrink-0" />
        </Button>
      </Switcher>
    </div>
  );
}
