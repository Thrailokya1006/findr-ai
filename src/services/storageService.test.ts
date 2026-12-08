import { describe, expect, it } from 'vitest';
import { uploadReportImage } from './storageService';

describe('storageService (Spark-plan Firestore image encoding)', () => {
  it('encodes a valid image into a bounded base64 Data URL with null storage path', async () => {
    const file = new File(['sample-jpeg-bytes'], 'wallet.jpg', {
      type: 'image/jpeg',
    });

    const result = await uploadReportImage(file);

    expect(result.imageStoragePath).toBeNull();
    expect(result.imageUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(result.imageHash.length).toBeGreaterThan(8);
  });

  it('rejects unsupported file types before encoding', async () => {
    const invalidFile = new File(['<svg></svg>'], 'diagram.svg', {
      type: 'image/svg+xml',
    });

    await expect(uploadReportImage(invalidFile)).rejects.toThrow(
      /please upload a jpeg, png, or webp image/i,
    );
  });
});
