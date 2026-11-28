"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  closestCenter,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { type Race, type Racer } from "@/lib/schemas";
import { orpc } from "@/lib/orpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SortableRacerRow } from "@/components/SortableRacerRow";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { InfoIcon } from "lucide-react";
import { orderSeasonRaces } from "@/lib/race-order";

type Editor = {
  raceId: string;
  title: string;
  label: string;
  date: string;
  lockTime: string;
  startingGrid: string[];
  cancelled: boolean;
  replacesRaceId: string;
};

const EMPTY_EDITOR: Editor = { raceId: "", title: "", label: "", date: "", lockTime: "", startingGrid: [], cancelled: false, replacesRaceId: "" };

function isoToDatetimeLocal(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type GridEditor = {
  raceId: string;
  order: string[];
};

const EMPTY_GRID_EDITOR: GridEditor = { raceId: "", order: [] };

type Props = {
  motorsportId: string;
  races: Race[];
  racers: Racer[];
  /** The admin seasons, for each one's active-driver list. */
  seasons?: { startDate: string; endDate: string; label: string; racerIds: string[] }[];
  onError: (msg: string) => void;
};

export function RacesSection({ motorsportId, races, racers, seasons = [], onError }: Props) {
  const queryClient = useQueryClient();
  const [showAllDrivers, setShowAllDrivers] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<Editor>(EMPTY_EDITOR);
  const [gridEditorOpen, setGridEditorOpen] = useState(false);
  const [gridEditor, setGridEditor] = useState<GridEditor>(EMPTY_GRID_EDITOR);

  function invalidateRaces() {
    queryClient.invalidateQueries({ queryKey: orpc.races.list.key() });
  }

  const createMutation = useMutation(orpc.races.create.mutationOptions({ onSuccess: invalidateRaces }));
  const updateMutation = useMutation(orpc.races.update.mutationOptions({ onSuccess: invalidateRaces }));
  const deleteMutation = useMutation(orpc.races.delete.mutationOptions({ onSuccess: invalidateRaces }));
  const setGridMutation = useMutation(orpc.races.setGrid.mutationOptions({ onSuccess: invalidateRaces }));

  const busy =
    createMutation.isPending || updateMutation.isPending || deleteMutation.isPending || setGridMutation.isPending;
  const racersById = Object.fromEntries(racers.map((r) => [r.id, r]));
  // The starting grid only offers the season's active drivers (when the admins set a list), plus anyone already on this grid.
  const editorSeason = seasons.find((s) => s.startDate <= editor.date && editor.date <= s.endDate) ?? null;
  const activeIds = editorSeason && editorSeason.racerIds.length > 0 ? new Set(editorSeason.racerIds) : null;
  const offered = showAllDrivers || !activeIds ? racers : racers.filter((r) => activeIds.has(r.id) || editor.startingGrid.includes(r.id));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleGridDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    setGridEditor((g) => {
      const oldIndex = g.order.indexOf(active.id as string);
      const newIndex = g.order.indexOf(over.id as string);
      return { ...g, order: arrayMove(g.order, oldIndex, newIndex) };
    });
  }

  function openEditor(race?: Race) {
    setEditor(race
      ? { raceId: race.id, title: race.title, label: race.label ?? "", date: race.date, lockTime: race.lockTime ? isoToDatetimeLocal(race.lockTime) : "", startingGrid: race.startingGrid, cancelled: race.cancelled ?? false, replacesRaceId: race.replacesRaceId ?? "" }
      : { ...EMPTY_EDITOR, raceId: crypto.randomUUID() }
    );
    setEditorOpen(true);
  }

  function openGridEditor(race: Race) {
    setGridEditor({ raceId: race.id, order: [...race.startingGrid] });
    setGridEditorOpen(true);
  }

  function toggleRacerId(racerId: string) {
    const startingGrid = editor.startingGrid.includes(racerId)
      ? editor.startingGrid.filter((id) => id !== racerId)
      : [...editor.startingGrid, racerId];
    setEditor({ ...editor, startingGrid });
  }

  async function commitRace() {
    if (!editor.title.trim() || !editor.date) return;
    const isNew = !races.some((r) => r.id === editor.raceId);
    try {
      if (isNew) {
        await createMutation.mutateAsync({
          id: editor.raceId,
          motorsportId,
          title: editor.title.trim(),
          label: editor.label.trim() || undefined,
          date: editor.date,
          lockTime: editor.lockTime ? new Date(editor.lockTime).toISOString() : undefined,
          startingGrid: editor.startingGrid,
          cancelled: editor.cancelled,
          replacesRaceId: editor.replacesRaceId || null,
        });
      } else {
        await updateMutation.mutateAsync({
          motorsportId,
          raceId: editor.raceId,
          patch: {
            title: editor.title.trim(),
            label: editor.label.trim() || undefined,
            date: editor.date,
            lockTime: editor.lockTime ? new Date(editor.lockTime).toISOString() : undefined,
            cancelled: editor.cancelled,
            replacesRaceId: editor.replacesRaceId || null,
          },
        });
        // races.update only patches details — racer selection changes must go
        // through setGrid, otherwise they're silently dropped and a race with an
        // empty grid never shows up as open on /predict.
        const existing = races.find((r) => r.id === editor.raceId);
        const gridChanged =
          !existing ||
          existing.startingGrid.length !== editor.startingGrid.length ||
          existing.startingGrid.some((id, i) => id !== editor.startingGrid[i]);
        if (gridChanged && editor.startingGrid.length > 0) {
          await setGridMutation.mutateAsync({
            motorsportId,
            raceId: editor.raceId,
            startingGrid: editor.startingGrid,
          });
        }
      }
      setEditorOpen(false);
    } catch (e) {
      // Replacement rule violations come back with a readable reason — show it.
      onError(e instanceof Error && e.message ? `Failed to save race: ${e.message}` : "Failed to save race.");
    }
  }

  async function commitGrid() {
    const race = races.find((r) => r.id === gridEditor.raceId);
    if (!race) return;
    try {
      await setGridMutation.mutateAsync({
        motorsportId,
        raceId: race.id,
        startingGrid: gridEditor.order,
      });
      setGridEditorOpen(false);
    } catch {
      onError("Failed to save starting grid.");
    }
  }

  async function handleRemove(race: Race) {
    try {
      await deleteMutation.mutateAsync({ motorsportId, raceId: race.id });
    } catch {
      onError("Failed to delete race.");
    }
  }

  const sorted = orderSeasonRaces(races, (r) => r.id);
  const racesById = Object.fromEntries(races.map((r) => [r.id, r]));
  // Cancelled races that nothing else replaces yet (plus the one this race already replaces).
  const replaceableRaces = sorted.filter(
    (r) =>
      r.id !== editor.raceId &&
      r.cancelled &&
      !r.replacesRaceId &&
      (!races.some((o) => o.replacesRaceId === r.id) || r.id === editor.replacesRaceId),
  );
  const gridRace = races.find((r) => r.id === gridEditor.raceId);
  const isNew = !races.some((r) => r.id === editor.raceId);

  return (
    <>
      <Card>
        <CardHeader>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Races</h2>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="space-y-1">
            {sorted.map((race) => (
              <li key={race.id} className="flex items-center justify-between py-1.5">
                <div>
                  <p className="text-sm font-medium">
                    {race.title}
                    {race.cancelled && (
                      <span className="ml-2 text-xs font-normal text-destructive">Cancelled</span>
                    )}
                    {race.replacesRaceId && racesById[race.replacesRaceId] && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        replaces {racesById[race.replacesRaceId].title}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {race.date}
                    {race.lockTime && (
                      <span className="ml-2 text-amber-600">
                        locks {new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(race.lockTime))}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex gap-1 items-center shrink-0">
                  {deleteMutation.isPending && deleteMutation.variables?.raceId === race.id && (
                    <Spinner className="w-3 h-3" />
                  )}
                  <Button variant="ghost" size="sm" onClick={() => openGridEditor(race)} disabled={busy}>Starting Grid</Button>
                  <Button variant="ghost" size="sm" onClick={() => openEditor(race)} disabled={busy}>Edit</Button>
                  <Button variant="ghost" size="sm" onClick={() => handleRemove(race)} disabled={busy}>Remove</Button>
                </div>
              </li>
            ))}
          </ul>
          {races.length > 0 && <Separator />}
          <Button variant="outline" onClick={() => openEditor()} disabled={busy}>
            Create new race
          </Button>
        </CardContent>
      </Card>

      <Dialog open={editorOpen} onOpenChange={(open) => { if (!open && !busy) setEditorOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isNew ? "Create race" : "Edit race"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Race title</label>
              <Input
                value={editor.title}
                onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1">
                <label className="text-xs text-muted-foreground">Column label (optional, e.g. AUS)</label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <InfoIcon className="size-3 text-muted-foreground cursor-default" />
                  </TooltipTrigger>
                  <TooltipContent>Shown as the column header on the standings page. Falls back to the full race title if blank.</TooltipContent>
                </Tooltip>
              </div>
              <Input
                value={editor.label}
                onChange={(e) => setEditor({ ...editor, label: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Date</label>
              <Input
                type="date"
                value={editor.date}
                onChange={(e) => setEditor({ ...editor, date: e.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Lock time (optional)</label>
              <Input
                type="datetime-local"
                value={editor.lockTime}
                onChange={(e) => setEditor({ ...editor, lockTime: e.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="race-cancelled"
                checked={editor.cancelled}
                onChange={(e) =>
                  setEditor({ ...editor, cancelled: e.target.checked, replacesRaceId: e.target.checked ? "" : editor.replacesRaceId })
                }
              />
              <label htmlFor="race-cancelled" className="text-sm cursor-pointer">
                Cancelled <span className="text-muted-foreground">— stays on the board in its stage, never predicted or scored</span>
              </label>
            </div>
            {!editor.cancelled && (
              <div className="space-y-1">
                <label htmlFor="race-replaces" className="text-xs text-muted-foreground">
                  Replaces a cancelled race (optional — takes that race&apos;s spot in the stages)
                </label>
                <select
                  id="race-replaces"
                  value={editor.replacesRaceId}
                  onChange={(e) => setEditor({ ...editor, replacesRaceId: e.target.value })}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">Doesn&apos;t replace anything</option>
                  {replaceableRaces.map((r) => (
                    <option key={r.id} value={r.id}>{r.title} ({r.date})</option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Drivers</label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const allSelected = offered.every((r) => editor.startingGrid.includes(r.id));
                    setEditor({ ...editor, startingGrid: allSelected ? [] : offered.map((r) => r.id) });
                  }}
                >
                  {offered.every((r) => editor.startingGrid.includes(r.id)) ? "Deselect all" : "Select all"}
                </Button>
              </div>
              {activeIds && editorSeason && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={showAllDrivers} onChange={(e) => setShowAllDrivers(e.target.checked)} />
                  Only the {editorSeason.label} season&apos;s active drivers are shown. Tick to show every driver.
                </label>
              )}
              <ul className="space-y-1 max-h-48 overflow-y-auto">
                {offered.map((racer) => (
                  <li key={racer.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id={`driver-${racer.id}`}
                      checked={editor.startingGrid.includes(racer.id)}
                      onChange={() => toggleRacerId(racer.id)}
                    />
                    <label htmlFor={`driver-${racer.id}`} className="text-sm cursor-pointer">
                      {racer.name} <span className="text-muted-foreground">— {racer.team}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={commitRace} disabled={busy || !editor.title.trim() || !editor.date}>
              {(createMutation.isPending || updateMutation.isPending || (editorOpen && setGridMutation.isPending)) && <Spinner className="w-3 h-3 mr-1" />}
              Save
            </Button>
            <Button variant="outline" onClick={() => setEditorOpen(false)} disabled={busy}>Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={gridEditorOpen} onOpenChange={(open) => { if (!open && !busy) setGridEditorOpen(false); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{gridRace?.title} — Starting Grid</DialogTitle>
          </DialogHeader>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleGridDragEnd}>
            <SortableContext items={gridEditor.order} strategy={verticalListSortingStrategy}>
              <ul className="space-y-1 max-h-[32rem] overflow-y-auto">
                {gridEditor.order.map((id, index) => {
                  const racer = racersById[id];
                  if (!racer) return null;
                  return <SortableRacerRow key={id} racerId={id} index={index} racer={racer} disabled={busy} />;
                })}
              </ul>
            </SortableContext>
          </DndContext>
          <DialogFooter>
            <Button onClick={commitGrid} disabled={busy}>
              {setGridMutation.isPending && <Spinner className="w-3 h-3 mr-1" />}
              Save
            </Button>
            <Button variant="outline" onClick={() => setGridEditorOpen(false)} disabled={busy}>Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
