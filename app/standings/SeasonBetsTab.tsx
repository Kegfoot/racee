"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CheckIcon, XIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { QueryError, QueryLoading } from "@/components/ui/query-state";
import { orpc } from "@/lib/orpc/client";
import { shortDay } from "@/components/season-props/SeasonPropInputs";
import { QuestionHeading } from "@/components/season-props/QuestionDetails";
import { SeasonBetsRules } from "@/components/season-props/SeasonBetsRules";

const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md border border-border bg-card p-3">
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="text-xl font-bold leading-tight">{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Standings → Season-long prop bets: your own picks against the answers. Other players' picks are never shown. */
export function SeasonBetsTab({ leagueId }: { leagueId: string }) {
  const query = useQuery(orpc.seasonProps.get.queryOptions({ input: { leagueId } }));
  if (query.isPending) return <QueryLoading />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => query.refetch()} />;
  const data = query.data;

  const note = data.pointsRevealed
    ? data.pointsReveal === "always"
      ? "Your points are added to your total as questions are answered."
      : "Your points are now included in your total."
    : data.pointsReveal === "racesLeft"
      ? data.revealAfterRace
        ? `Your points will be added to your total starting after the ${data.revealAfterRace}.`
        : `Your points will be added to your total when ${data.revealRacesLeft} race${data.revealRacesLeft === 1 ? " is" : "s are"} left.`
      : data.pointsReveal === "manual"
        ? "Your points will be added to your total when your commissioner releases them."
        : "Your points will be added to your total when the season ends.";

  const graded = data.questions.filter((q) => data.myByQuestion[q.questionId] !== null && data.myByQuestion[q.questionId] !== undefined);
  const right = graded.filter((q) => data.myByQuestion[q.questionId] === true).length;
  const earned = Object.values(data.myQuestionPoints).reduce((a, p) => a + p.driverPoints, 0);
  const missing = data.questions.some((q) => !(data.myPicks[q.questionId] ?? "").trim());

  return (
    <div className="space-y-4">
      <p className="rounded-md border border-border bg-subtle px-4 py-3 text-sm">{note}</p>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Right so far" value={`${right} / ${graded.length}`} sub={`${data.questions.length} questions in all`} />
        <Stat label={data.pointsRevealed ? "Points counted" : "Points earned"} value={`+${pts(earned)}`} sub={data.pointsRevealed ? "Included in your total" : "Not in your total yet"} />
      </div>

      <div className="space-y-3">
        {data.questions.map((q) => {
          const pick = (data.myPicks[q.questionId] ?? "").trim();
          const verdict = data.myByQuestion[q.questionId];
          const worth = data.myQuestionPoints[q.questionId];
          return (
            <Card key={q.questionId}>
              <CardContent className="space-y-2 pt-6">
                <QuestionHeading prompt={q.prompt} description={q.description} imageUrl={q.imageUrl} />
                <p className="flex flex-wrap items-center gap-1.5 text-sm">
                  <span className="text-muted-foreground">Your pick:</span> <span className="font-semibold">{pick || "none yet"}</span>
                  {pick && verdict === true && <CheckIcon className="size-4 text-green-500" aria-label="Right" />}
                  {pick && verdict === false && <XIcon className="size-4 text-destructive" aria-label="Wrong" />}
                  {verdict === true && worth && worth.driverPoints > 0 && (
                    <span className="rounded-sm bg-green-500/15 px-1.5 py-0.5 font-mono text-xs text-green-500">+{pts(worth.driverPoints)}</span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {q.answerState === "pending" && "No answer yet."}
                  {q.answerState === "voided" && "Thrown out: nobody scores this one."}
                  {(q.answerState === "answered" || q.answerState === "running") && (
                    <>
                      {q.answerState === "running" ? "Current answer" : "Answer"}:{" "}
                      <span className="text-foreground">{q.correctAnswers.join(", ")}</span>
                      {q.answerState === "running" && q.answerUpdatedAt && ` (updated ${shortDay(q.answerUpdatedAt)}, still changing)`}
                    </>
                  )}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardContent className="space-y-2 pt-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">What they&apos;re worth</p>
          <SeasonBetsRules leagueId={leagueId} showQuestions={false} />
        </CardContent>
      </Card>

      {data.canPick && (
        <Link href="/predict/season" className="inline-block text-sm underline hover:text-foreground">
          {missing ? "Make your picks" : "Change your picks"}
        </Link>
      )}
    </div>
  );
}
