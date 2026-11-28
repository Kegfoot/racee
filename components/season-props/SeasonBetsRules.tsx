"use client";

import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/lib/orpc/client";
import { QuestionHeading } from "@/components/season-props/QuestionDetails";

const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** How the season-long prop bets score: the scale, flat-point questions, and the league's questions. */
export function SeasonBetsRules({ leagueId, showQuestions = true }: { leagueId: string; showQuestions?: boolean }) {
  const query = useQuery(orpc.seasonProps.get.queryOptions({ input: { leagueId } }));
  const data = query.data;
  if (!data || !data.enabled || data.questions.length === 0) return null;
  const scale = [...data.scale].sort((a, b) => a.correct - b.correct);
  const showTeam = scale.some((s) => s.teamPoints > 0) || data.questions.some((q) => q.scoring === "flat" && q.flatTeamPoints > 0);
  const flat = data.questions.filter((q) => q.scoring === "flat");

  return (
    <div className="space-y-3 text-sm">
      {scale.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            Questions on the scale are worth more the more of them you get right. Total points for how many you have right:
          </p>
          <div className="divide-y divide-border rounded-sm border border-border">
            {scale.map((s) => (
              <div key={s.correct} className="flex items-center justify-between px-3 py-1.5 text-xs">
                <span>{s.correct} right</span>
                <span className="font-mono tabular-nums">
                  {pts(s.driverPoints)} pts{showTeam ? ` · ${pts(s.teamPoints)} for your team` : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {flat.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Flat-point questions: {flat.map((q) => `${q.prompt} (+${pts(q.flatDriverPoints)}${showTeam && q.flatTeamPoints ? ` / team +${pts(q.flatTeamPoints)}` : ""})`).join("; ")}.
        </p>
      )}
      {showQuestions && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">The questions</p>
          {data.questions.map((q) => (
            <QuestionHeading key={q.questionId} prompt={q.prompt} description={q.description} imageUrl={q.imageUrl} size="sm" />
          ))}
        </div>
      )}
    </div>
  );
}
