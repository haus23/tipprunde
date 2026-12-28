import { Disclosure, cx } from "@tipprunde/ui";
import { useId } from "react";

import { AppLink } from "#/components/app-link.tsx";
import { useScopedPath } from "#/components/championship-scope.tsx";
import { useCurrentUser } from "#/components/use-current-user.ts";
import type { ExtraQuestion } from "#/lib/extra-questions.server.ts";
import type { RankedPlayer } from "#/lib/ranking.server.ts";
import { formatPoints } from "#/lib/utils.ts";

export function QuestionBlock({
  question,
  ranking,
  pointsPublished,
}: {
  question: ExtraQuestion;
  ranking: RankedPlayer[];
  pointsPublished: boolean;
}) {
  const scoped = useScopedPath();
  const currentUserId = useCurrentUser()?.id;
  const headingId = useId();
  const answersByUser = new Map(question.extraAnswers.map((a) => [a.userId, a]));

  return (
    <Disclosure
      name="zusatzfragen"
      title={
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-medium">
            {question.question}
          </h2>
          {question.description && (
            <p className="text-subtle text-sm whitespace-pre-line">{question.description}</p>
          )}
          <p className="text-subtle mt-1 text-sm">
            {pointsPublished ? "Richtige Antwort:" : "Aktueller Stand:"}{" "}
            <span className="text-app">{question.answer ?? "noch offen"}</span>
          </p>
        </div>
      }
      className="border-subtle border-b last:border-b-0"
      // px-4 below xs so the summary prose clears the viewport edge like the
      // rest of the site — and it lands at 16px, exactly where the body's own
      // table text sits (body px-2 + cell px-2), so the two line up.
      // Gray while open, like an open round (see RoundAccordion).
      summaryClassName="group-open:bg-surface-raised items-start px-4 xs:px-3"
    >
      <table aria-labelledby={headingId} className="w-full text-base">
        <thead>
          <tr className="border-subtle text-muted border-b text-left text-xs tracking-wide uppercase">
            <th className="xs:px-3 px-2 pt-2 pb-3 font-medium">Spieler</th>
            <th className="xs:px-3 px-2 pt-2 pb-3 font-medium">Antwort</th>
            <th className="xs:px-3 w-px px-2 pt-2 pb-3 text-center font-medium">Pkt</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((player) => {
            const answer = answersByUser.get(player.userId);
            return (
              <tr
                key={player.userId}
                className={cx(
                  "border-subtle border-b last:border-b-0",
                  player.userId === currentUserId && "own-row",
                )}
              >
                <td className="xs:px-3 px-2 py-3 font-medium">
                  <AppLink href={scoped(`/tipps/${player.slug}`)}>{player.name}</AppLink>
                </td>
                <td className="xs:px-3 px-2 py-3">{answer?.answer ?? "–"}</td>
                <td className="xs:px-3 w-px px-2 py-3 text-center tabular-nums">
                  {answer?.points != null ? formatPoints(answer.points) : "–"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Disclosure>
  );
}
