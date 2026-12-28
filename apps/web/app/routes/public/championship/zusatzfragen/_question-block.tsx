import { cx } from "@tipprunde/ui";
import { useId } from "react";

import { AppLink } from "#/components/app-link.tsx";
import { useScopedPath } from "#/components/championship-scope.tsx";
import { useCurrentUser } from "#/components/use-current-user.ts";
import type { ExtraQuestion } from "#/lib/extra-questions.server.ts";
import type { RankedPlayer } from "#/lib/ranking.server.ts";
import { formatPoints } from "#/lib/utils.ts";

/** One question with everyone's answers: always open, there are hardly ever
 * more than two per championship. */
export function QuestionBlock({
  number,
  question,
  ranking,
  pointsPublished,
}: {
  /** Null when it is the only one: nothing to count. */
  number: number | null;
  question: ExtraQuestion;
  ranking: RankedPlayer[];
  pointsPublished: boolean;
}) {
  const scoped = useScopedPath();
  const currentUserId = useCurrentUser()?.id;
  const headingId = useId();
  const answersByUser = new Map(question.extraAnswers.map((a) => [a.userId, a]));

  return (
    // Four rows of the page's grid: question, description, answer, table. Side
    // by side, each part starts on one line with its neighbour's. The spacing
    // sits on the parts, so a row without a description takes no room.
    <section
      aria-labelledby={headingId}
      className="row-span-4 grid min-w-0 grid-rows-subgrid pb-12 last:pb-0"
    >
      <div className="xs:px-0 px-4">
        {number !== null && (
          <p className="text-brand mb-1 text-xs font-semibold tracking-widest uppercase">
            Frage {number}
          </p>
        )}
        <h2 id={headingId} className="text-lg leading-snug font-semibold">
          {question.question}
        </h2>
      </div>
      {/* Always there, even empty: it holds the description's row. */}
      <div className="xs:px-0 px-4">
        {question.description && (
          <p className="text-subtle mt-1 text-sm whitespace-pre-line">{question.description}</p>
        )}
      </div>
      <p className="xs:px-0 px-4 pt-3 pb-4">
        <span className="text-subtle mr-2.5 text-sm">
          {pointsPublished ? "Richtige Antwort:" : "Aktueller Stand:"}
        </span>
        <span className="text-lg font-semibold">{question.answer ?? "noch offen"}</span>
      </p>
      <table aria-labelledby={headingId} className="w-full self-start text-base">
        <thead>
          <tr className="border-subtle bg-surface-raised text-muted border-b text-left text-xs tracking-wide uppercase">
            <th className="xs:px-3 xs:py-2.5 px-2 py-2 font-medium">Spieler</th>
            <th className="xs:px-3 xs:py-2.5 px-2 py-2 font-medium">Antwort</th>
            <th className="xs:px-3 xs:py-2.5 w-px px-2 py-2 text-center font-medium">Pkt</th>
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
    </section>
  );
}
