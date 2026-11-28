"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Racer } from "@/lib/schemas";
import { orpc } from "@/lib/orpc/client";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Pick a season, then tick which drivers are active in it. New picks only offer the active ones. */
export function ActiveDriversCard({ racers, motorsportId, onError }: { racers: Racer[]; motorsportId: string; onError: (msg: string) => void }) {
  const queryClient = useQueryClient();
  const seasonsQuery = useQuery(orpc.motorsports.seasons.queryOptions({ input: { motorsportId } }));
  const [seasonId, setSeasonId] = useState<string>("");
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [saved, setSaved] = useState(false);

  const seasons = seasonsQuery.data?.seasons ?? [];
  const current = seasons.find((s) => s.seasonId === seasonId) ?? seasons[seasons.length - 1] ?? null;
  const ticked = current ? (drafts[current.seasonId] ?? current.racerIds) : [];

  const save = useMutation(
    orpc.motorsports.setSeasonRacers.mutationOptions({
      onSuccess: () => {
        setSaved(true);
        if (current) setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([id]) => id !== current.seasonId)));
        queryClient.invalidateQueries({ queryKey: orpc.motorsports.seasons.key() });
        queryClient.invalidateQueries({ queryKey: orpc.seasonProps.key() });
      },
      onError: (e) => onError(e instanceof Error && e.message ? e.message : "Couldn't save the active drivers."),
    }),
  );

  const sorted = [...racers].sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name));
  const set = (ids: string[]) => {
    if (!current) return;
    setSaved(false);
    setDrafts({ ...drafts, [current.seasonId]: ids });
  };

  return (
    <Card>
      <CardHeader>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Active drivers by season</h2>
      </CardHeader>
      <CardContent className="space-y-3">
        {seasonsQuery.isPending ? (
          <Spinner className="w-4 h-4" />
        ) : seasons.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add a season first (Admin → Seasons), then pick its drivers here.</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Pick a season and tick the drivers racing in it. Season-long prop bets and the race starting-grid picker only offer these drivers.
              Nothing ticked means every driver is offered. Race results, past picks and history are never limited by this.
            </p>
            <Select value={current?.seasonId ?? ""} onValueChange={(v) => { setSeasonId(v); setSaved(false); }}>
              <SelectTrigger className="w-full sm:w-72">
                <SelectValue placeholder="Choose a season" />
              </SelectTrigger>
              <SelectContent>
                {seasons.map((s) => (
                  <SelectItem key={s.seasonId} value={s.seasonId}>
                    {s.label} {s.racerIds.length > 0 ? `(${s.racerIds.length} active)` : "(all drivers)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => set(racers.map((r) => r.id))}>Tick all</Button>
              <Button type="button" variant="outline" size="sm" onClick={() => set([])}>Clear (every driver)</Button>
            </div>
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {sorted.map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id={`active-${r.id}`}
                    checked={ticked.includes(r.id)}
                    onChange={() => set(ticked.includes(r.id) ? ticked.filter((id) => id !== r.id) : [...ticked, r.id])}
                  />
                  <label htmlFor={`active-${r.id}`} className="cursor-pointer text-sm">
                    {r.name} <span className="text-muted-foreground">— {r.team}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                disabled={save.isPending || !current}
                onClick={() => current && save.mutate({ motorsportId, seasonId: current.seasonId, racerIds: ticked })}
              >
                {save.isPending && <Spinner className="w-3 h-3 mr-1" />}
                Save
              </Button>
              {saved && <span className="text-xs text-muted-foreground">Saved.</span>}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
