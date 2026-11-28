import { blob } from "@/lib/blob";
import { seasonQuestionImagePath } from "@/lib/paths";
import { PersistenceError } from "@/server/repositories/errors";
import type { UploadedImage } from "@/server/services/image-upload";
import type { ISeasonQuestionImageRepository } from "./ISeasonQuestionImageRepository";

export class BlobSeasonQuestionImageRepository implements ISeasonQuestionImageRepository {
  async find(scope: string, questionId: string): Promise<UploadedImage | null> {
    const path = seasonQuestionImagePath(scope, questionId);
    try {
      return await blob.readBinary(path);
    } catch (e) {
      throw new PersistenceError("read", path, e);
    }
  }

  async save(scope: string, questionId: string, image: UploadedImage): Promise<void> {
    const path = seasonQuestionImagePath(scope, questionId);
    try {
      await blob.writeBinary(path, image.data, image.contentType);
    } catch (e) {
      throw new PersistenceError("write", path, e);
    }
  }
}
