import { InvariantViolationError, NotFoundError } from "@/server/domain/errors";
import { assertLeagueCommissioner } from "@/server/roles/league";
import { parseImageDataUrl } from "@/server/services/image-upload";
import type { ILeagueRepository, IUserModerationRepository } from "@/server/repositories";
import type { ISeasonQuestionImageRepository } from "@/server/repositories/season-question-image/ISeasonQuestionImageRepository";

export type SetSeasonQuestionImagePayload = {
  actorUserId: string;
  /** True when the caller is a site admin (the admins' library); otherwise `leagueId` must be given. */
  asAdmin: boolean;
  leagueId: string | null;
  questionId: string;
  dataUrl: string;
};

/** Stores a question's picture and returns the path to show it. Commissioners for their league's own questions, admins for the library. */
export class SetSeasonQuestionImageCommand {
  constructor(
    private readonly leagues: ILeagueRepository,
    private readonly images: ISeasonQuestionImageRepository,
    private readonly moderation: IUserModerationRepository,
  ) {}

  async execute(payload: SetSeasonQuestionImagePayload): Promise<{ url: string }> {
    let scope = "library";
    if (!payload.asAdmin) {
      if (!payload.leagueId) throw new InvariantViolationError("Which league is this question for?");
      const league = await this.leagues.findById(payload.leagueId);
      if (!league) throw new NotFoundError("League", payload.leagueId);
      assertLeagueCommissioner(payload.actorUserId, league);
      if ((await this.moderation.find(payload.actorUserId)).uploadsBlocked) {
        throw new InvariantViolationError("Photo uploads are turned off for your account.");
      }
      scope = league.leagueId;
    }
    const image = parseImageDataUrl(payload.dataUrl);
    await this.images.save(scope, payload.questionId, image);
    return { url: `/api/season-question-image/${scope}/${payload.questionId}?v=${Date.now()}` };
  }
}
