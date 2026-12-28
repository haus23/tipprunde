import { cx } from "@tipprunde/ui";

import { viewedChampionshipContext } from "#/lib/context.ts";
import { getExtraQuestions } from "#/lib/extra-questions.server.ts";
import { getRanking } from "#/lib/ranking.server.ts";

import type { Route } from "./+types/index";
import { QuestionBlock } from "./_question-block.tsx";

export async function loader({ context }: Route.LoaderArgs) {
  // Non-null: the branch layout above throws when it cannot resolve one.
  const championship = context.get(viewedChampionshipContext)!;

  const [ranking, questions] = await Promise.all([
    getRanking(championship.id),
    getExtraQuestions(championship.id),
  ]);

  return {
    championshipName: championship.name,
    questions,
    ranking,
    pointsPublished: championship.extraQuestionPointsPublished,
  };
}

export default function Zusatzfragen({ loaderData }: Route.ComponentProps) {
  const { championshipName, questions, ranking, pointsPublished } = loaderData;

  // Title and championship name come from the rahmen (_overview-nav.tsx).
  return (
    <div className={cx("mx-auto w-full", questions.length < 2 && "max-w-3xl")}>
      <title>{`Zusatzfragen · ${championshipName} · runde.tips`}</title>
      {questions.length === 0 ? (
        <p className="text-subtle py-16 text-center text-base">
          Keine Zusatzfragen für dieses Turnier.
        </p>
      ) : (
        <div className={cx("grid grid-cols-1 gap-x-10", questions.length > 1 && "lg:grid-cols-2")}>
          {questions.map((question, index) => (
            <QuestionBlock
              key={question.id}
              number={questions.length > 1 ? index + 1 : null}
              question={question}
              ranking={ranking}
              pointsPublished={pointsPublished}
            />
          ))}
        </div>
      )}
    </div>
  );
}
