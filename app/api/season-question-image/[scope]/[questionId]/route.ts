import { getSession } from "@/server/auth/server";
import { BlobSeasonQuestionImageRepository } from "@/server/repositories/season-question-image/BlobSeasonQuestionImageRepository";

const images = new BlobSeasonQuestionImageRepository();

/** Serves a season question's picture to signed-in users. The `?v=` version changes on every upload, which keeps the long cache correct. */
export async function GET(_request: Request, ctx: { params: Promise<{ scope: string; questionId: string }> }) {
  const session = await getSession();
  if (!session) return new Response(null, { status: 401 });
  const { scope, questionId } = await ctx.params;
  const image = await images.find(scope, questionId);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Blob([image.data as BlobPart], { type: image.contentType }), {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
