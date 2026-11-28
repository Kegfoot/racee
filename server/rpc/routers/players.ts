import { z } from "zod";
import { authed } from "@/server/rpc/procedures";
import { RacerSchema, PropNameSchema } from "@/lib/schemas";
import { PrismaUserRepository } from "@/server/repositories/user/PrismaUserRepository";
import { BlobLeagueRepository } from "@/server/repositories/league/BlobLeagueRepository";
import { BlobRacerRepository } from "@/server/repositories/racer/BlobRacerRepository";
import { BlobRaceRepository } from "@/server/repositories/race/BlobRaceRepository";
import { BlobRacePredictionBookRepository } from "@/server/repositories/race-prediction-book/BlobRacePredictionBookRepository";
import { BlobSeasonPropsRepository } from "@/server/repositories/season-props/BlobSeasonPropsRepository";
import { BlobSeasonQuestionLibraryRepository } from "@/server/repositories/season-question-library/BlobSeasonQuestionLibraryRepository";
import { UserProfileStatsQuery } from "@/server/queries/user-profile-stats/UserProfileStatsQuery";

const userRepo = new PrismaUserRepository();
const leagueRepo = new BlobLeagueRepository();
const racerRepo = new BlobRacerRepository();
const raceRepo = new BlobRaceRepository();
const bookRepo = new BlobRacePredictionBookRepository();
const userProfileStatsQuery = new UserProfileStatsQuery(userRepo, leagueRepo, racerRepo, raceRepo, bookRepo, new BlobSeasonPropsRepository(), new BlobSeasonQuestionLibraryRepository());

// Same client-facing racer shape as server/rpc/routers/predictions.ts's
// RacerDTOSchema — IUserProfileStatsQuery.ts's RacerDTO never carries
// motorsportId either. Derived from RacerSchema.
const RacerDTOSchema = RacerSchema.omit({ motorsportId: true });

// Mirrors server/queries/user-profile-stats/IUserProfileStatsQuery.ts's DTOs exactly.
const PlayerIdentitySchema = z.object({
  userId: z.string(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
});

const PlayerSummarySchema = z.object({
  overallPropAccuracy: z.number(),
  totalRacesPredicted: z.number(),
  totalPropsAnswered: z.number(),
});

const PropAccuracySchema = z.object({
  propType: PropNameSchema,
  correctWeight: z.number(),
  totalWeight: z.number(),
  accuracy: z.number(),
});

const TrendPointSchema = z.object({
  raceId: z.string(),
  date: z.string(),
  title: z.string(),
  propWeightedAccuracy: z.number().nullable(),
});

const DeduplicatedPropPickSchema = z.object({
  propType: PropNameSchema,
  answer: z.string(),
  weight: z.number(),
  isCorrect: z.boolean(),
  correctAnswers: z.array(z.string()),
});

const RacePickEntrySchema = z.object({
  raceId: z.string(),
  title: z.string(),
  date: z.string(),
  leagueCount: z.number(),
  isGraded: z.boolean(),
  propPicks: z.array(DeduplicatedPropPickSchema),
  propWeightedAccuracy: z.number().nullable(),
});

const UserProfileStatsResultSchema = z.object({
  player: PlayerIdentitySchema,
  summary: PlayerSummarySchema,
  propAccuracy: z.array(PropAccuracySchema),
  seasonBets: z.object({ answered: z.number(), correct: z.number(), accuracy: z.number() }).nullable(),
  trendLine: z.array(TrendPointSchema),
  pickFeed: z.array(RacePickEntrySchema),
  racersById: z.record(z.string(), RacerDTOSchema),
});

export const playersRouter = {
  /**
   * A player's prediction-history stats and pick feed. Ports
   * `GET /api/players/[userId]`. That legacy route was public; requiring
   * `authed` here is an intended lockdown per the migration brief.
   */
  profileStats: authed
    .input(z.object({ userId: z.string(), leagueId: z.string().uuid().nullish() }))
    .output(UserProfileStatsResultSchema)
    .handler(async ({ context, input }) => {
      return await userProfileStatsQuery.execute(input.userId, input.leagueId, context.session.user.id);
    }),
};
