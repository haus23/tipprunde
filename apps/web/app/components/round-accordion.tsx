import { Disclosure } from "@tipprunde/ui";
import type { ReactNode } from "react";

interface Props {
  title: string;
  meta?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function RoundAccordion({ title, meta, defaultOpen, children }: Props) {
  return (
    <Disclosure
      name="runden"
      title={title}
      meta={meta}
      defaultOpen={defaultOpen}
      className="border-subtle border-b last:border-b-0"
      // Open, the round's own row is the gray bar over its table, so the
      // table's head stays plain: one bar per table.
      summaryClassName="group-open:bg-surface-raised"
    >
      {children}
    </Disclosure>
  );
}
