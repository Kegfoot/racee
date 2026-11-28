import type { IMotorsportCalendarRepository, IRacerRepository } from "@/server/repositories";
import { InvariantViolationError } from "@/server/domain/errors";

/** Admins choose which drivers are active in a season. */
export class SetSeasonRacersCommand {
  constructor(
    private readonly calendars: IMotorsportCalendarRepository,
    private readonly racers: IRacerRepository,
  ) {}

  async execute(payload: { motorsportId: string; seasonId: string; racerIds: string[] }): Promise<void> {
    const calendar = await this.calendars.findByMotorsport(payload.motorsportId);
    const known = new Set((await this.racers.findAll()).filter((r) => r.motorsportId === payload.motorsportId).map((r) => r.racerId));
    if (payload.racerIds.some((id) => !known.has(id))) throw new InvariantViolationError("One of those drivers doesn't exist");
    calendar.setRacerIds(payload.seasonId, payload.racerIds);
    await this.calendars.save(calendar);
  }
}
