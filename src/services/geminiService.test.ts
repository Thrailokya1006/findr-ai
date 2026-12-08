import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AI } from 'firebase/ai';
import {
  analyzeItemWithGemini,
  clearGeminiAnalysisCache,
  GeminiServiceError,
  sanitizeDescriptionForAi,
} from './geminiService';

const FAKE_AI = {} as AI;

function createValidJsonResponse(): string {
  return JSON.stringify({
    likelyCategory: 'bag_luggage',
    primaryColor: 'Navy',
    secondaryColors: ['Tan'],
    brandOrText: 'Herschel',
    shape: 'Daypack backpack',
    material: 'Canvas',
    distinctiveMarks: ['Red-white striped liner'],
    accessories: ['Brass zipper pull'],
    tags: ['backpack', 'herschel', 'navy'],
    imageOrigin: 'photograph',
    imageOriginNote: 'Standard camera photo appearance.',
    confidenceNote: 'Clear exterior view.',
    summary: 'Navy canvas Herschel backpack with tan straps.',
    analysisConfidence: 'high',
  });
}

describe('geminiService', () => {
  beforeEach(() => {
    clearGeminiAnalysisCache();
  });

  it('strips email addresses and phone numbers before sending text context', () => {
    const cleaned = sanitizeDescriptionForAi(
      'Lost near dorm. Contact alex@example.com or +1 (555) 234-5678.',
    );
    expect(cleaned).not.toContain('alex@example.com');
    expect(cleaned).not.toContain('234-5678');
    expect(cleaned).toContain('[redacted-email]');
    expect(cleaned).toContain('[redacted-number]');
  });

  it('throws NOT_CONFIGURED cleanly when Firebase AI Logic is unavailable', async () => {
    const file = new File(['img-bytes'], 'bag.jpg', { type: 'image/jpeg' });

    await expect(
      analyzeItemWithGemini(
        { imageFile: file, description: 'Navy backpack' },
        { getAiInstance: () => null },
      ),
    ).rejects.toMatchObject({
      name: 'GeminiServiceError',
      code: 'NOT_CONFIGURED',
    });
  });

  it('caches unchanged image + description so repeated analysis does not call Gemini again', async () => {
    const file = new File(['same-image-data'], 'bag.jpg', { type: 'image/jpeg' });
    const generateContent = vi.fn().mockResolvedValue({
      response: { text: () => createValidJsonResponse() },
    });

    const first = await analyzeItemWithGemini(
      { imageFile: file, description: 'Navy canvas backpack' },
      {
        getAiInstance: () => FAKE_AI,
        getModel: () => ({ generateContent }),
      },
    );

    const second = await analyzeItemWithGemini(
      { imageFile: file, description: 'Navy canvas backpack' },
      {
        getAiInstance: () => FAKE_AI,
        getModel: () => ({ generateContent }),
      },
    );

    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(first.fromCache).toBe(false);
    expect(second.fromCache).toBe(true);
    expect(second.characteristics.brandOrText).toBe('Herschel');
  });

  it('throws INVALID_RESPONSE when Gemini returns malformed JSON', async () => {
    const file = new File(['img'], 'broken.png', { type: 'image/png' });
    const generateContent = vi.fn().mockResolvedValue({
      response: { text: () => 'not-valid-json' },
    });

    await expect(
      analyzeItemWithGemini(
        { imageFile: file },
        {
          getAiInstance: () => FAKE_AI,
          getModel: () => ({ generateContent }),
        },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('maps API rejections and timeouts cleanly', async () => {
    const file = new File(['img'], 'timeout.webp', { type: 'image/webp' });
    const generateContent = vi
      .fn()
      .mockRejectedValue(new Error('Request deadline exceeded'));

    await expect(
      analyzeItemWithGemini(
        { imageFile: file },
        {
          getAiInstance: () => FAKE_AI,
          getModel: () => ({ generateContent }),
        },
      ),
    ).rejects.toBeInstanceOf(GeminiServiceError);

    await expect(
      analyzeItemWithGemini(
        { imageFile: file },
        {
          getAiInstance: () => FAKE_AI,
          getModel: () => ({ generateContent }),
        },
      ),
    ).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
});
