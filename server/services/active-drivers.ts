/**
 * The drivers offered in new picks for a season: the ones the admins marked
 * active, or everyone in the motorsport when no list was set (so an unset
 * season never leaves a picker empty). Only ever used for choices — saved
 * picks, results and history are never filtered by it.
 */
export function activeDrivers<T extends { racerId: string; motorsportId: string }>(
  racers: readonly T[],
  motorsportId: string,
  season: { racerIds: readonly string[] } | null,
): T[] {
  const sport = racers.filter((r) => r.motorsportId === motorsportId);
  if (!season || season.racerIds.length === 0) return sport;
  const active = new Set(season.racerIds);
  const picked = sport.filter((r) => active.has(r.racerId));
  return picked.length > 0 ? picked : sport;
}
