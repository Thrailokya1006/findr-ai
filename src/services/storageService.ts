import { prepareFirestoreImageDataUrl } from '../utils/imageProcessor';
import { validateImageFile } from '../utils/validation';

export interface UploadedReportImage {
  imageUrl: string;
  imageStoragePath: null;
  imageHash: string;
}

/**
 * Encodes a validated item photo into a compressed Data URL stored inside the
 * Cloud Firestore report document, avoiding Firebase Cloud Storage billing on
 * the free Spark plan.
 */
export async function uploadReportImage(file: File): Promise<UploadedReportImage> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const encoded = await prepareFirestoreImageDataUrl(file);
  return {
    imageUrl: encoded.dataUrl,
    imageStoragePath: null,
    imageHash: encoded.sha256Hex,
  };
}
