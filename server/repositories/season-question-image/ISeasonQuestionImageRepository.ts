import type { UploadedImage } from "@/server/services/image-upload";

/** Pictures for season-bet questions. Scope is a league id (that league's own questions) or "library" (the admins'). */
export interface ISeasonQuestionImageRepository {
  find(scope: string, questionId: string): Promise<UploadedImage | null>;
  save(scope: string, questionId: string, image: UploadedImage): Promise<void>;
}
