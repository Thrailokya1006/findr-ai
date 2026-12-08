import { UPLOAD_CONSTRAINTS } from '../config/scoring';

export interface ProcessedImage {
  blob: Blob;
  contentType: string;
  sha256Hex: string;
}

async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  const maybeArrayBuffer = Reflect.get(blob, 'arrayBuffer') as
    (() => Promise<ArrayBuffer>) | undefined;
  if (typeof maybeArrayBuffer === 'function') {
    return await blob.arrayBuffer();
  }

  return await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read blob as ArrayBuffer.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('FileReader failed reading blob.'));
    };
    reader.readAsArrayBuffer(blob);
  });
}

export async function computeBlobSha256(blob: Blob): Promise<string> {
  const cryptoObj = Reflect.get(globalThis, 'crypto') as Crypto | undefined;
  const subtle = cryptoObj?.subtle;
  if (!subtle) {
    return `fallback-${String(blob.size)}-${String(Date.now())}`;
  }

  const buffer = await readBlobAsArrayBuffer(blob);
  const digest = await subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve(img);
    };
    img.onerror = () => {
      reject(new Error('Could not decode selected image.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

/**
 * Resizes large images on the client before uploading to Firebase Storage
 * to reduce bandwidth and storage footprint. Falls back gracefully in headless
 * environments (such as jsdom unit tests) without full canvas support.
 */
export async function prepareImageForUpload(file: File): Promise<ProcessedImage> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    const sha256Hex = await computeBlobSha256(file);
    return {
      blob: file,
      contentType: file.type || 'image/jpeg',
      sha256Hex,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const maxDim = UPLOAD_CONSTRAINTS.maxCompressedDimensionPx;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));

    if (scale >= 1 && file.size <= 750 * 1024) {
      const sha256Hex = await computeBlobSha256(file);
      return {
        blob: file,
        contentType: file.type || 'image/jpeg',
        sha256Hex,
      };
    }

    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const sha256Hex = await computeBlobSha256(file);
      return {
        blob: file,
        contentType: file.type || 'image/jpeg',
        sha256Hex,
      };
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const compressed = await canvasToBlob(
      canvas,
      outputType,
      UPLOAD_CONSTRAINTS.compressedQuality,
    );

    const finalBlob =
      compressed && compressed.size > 0 && compressed.size < file.size
        ? compressed
        : file;
    const finalType = finalBlob === compressed ? outputType : file.type || 'image/jpeg';
    const sha256Hex = await computeBlobSha256(finalBlob);

    return {
      blob: finalBlob,
      contentType: finalType,
      sha256Hex,
    };
  } catch {
    const sha256Hex = await computeBlobSha256(file);
    return {
      blob: file,
      contentType: file.type || 'image/jpeg',
      sha256Hex,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface FirestoreEncodedImage {
  dataUrl: string;
  contentType: string;
  sha256Hex: string;
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode image as a data URL.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('FileReader failed encoding image.'));
    };
    reader.readAsDataURL(blob);
  });
}

async function compressForFirestoreBudget(
  file: File,
): Promise<{ blob: Blob; contentType: string }> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return { blob: file, contentType: file.type || 'image/jpeg' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const passes: ReadonlyArray<{ maxDim: number; quality: number }> = [
      { maxDim: UPLOAD_CONSTRAINTS.firestoreImageMaxDimensionPx, quality: 0.78 },
      { maxDim: 560, quality: 0.64 },
      { maxDim: 420, quality: 0.5 },
    ];

    let bestBlob: Blob = file;
    let bestType = file.type || 'image/jpeg';

    for (const pass of passes) {
      const scale = Math.min(1, pass.maxDim / Math.max(img.width, img.height));
      const targetWidth = Math.max(1, Math.round(img.width * scale));
      const targetHeight = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        break;
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const encoded = await canvasToBlob(canvas, 'image/jpeg', pass.quality);
      if (encoded && encoded.size > 0 && encoded.size < bestBlob.size) {
        bestBlob = encoded;
        bestType = 'image/jpeg';
      }

      if (bestBlob.size <= UPLOAD_CONSTRAINTS.firestoreImageTargetBytes) {
        break;
      }
    }

    return { blob: bestBlob, contentType: bestType };
  } catch {
    return { blob: file, contentType: file.type || 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compresses an uploaded photo into a Firestore-safe Data URL so item images
 * persist directly inside Cloud Firestore on the free Firebase Spark plan
 * without requiring Firebase Cloud Storage billing.
 */
export async function prepareFirestoreImageDataUrl(
  file: File,
): Promise<FirestoreEncodedImage> {
  const { blob, contentType } = await compressForFirestoreBudget(file);
  const dataUrl = await blobToDataUrl(blob);

  if (dataUrl.length > UPLOAD_CONSTRAINTS.firestoreImageMaxDataUrlLength) {
    throw new Error(
      'Compressed image still exceeds the Cloud Firestore document size budget. Please choose a smaller photo.',
    );
  }

  const sha256Hex = await computeBlobSha256(blob);
  return {
    dataUrl,
    contentType,
    sha256Hex,
  };
}
