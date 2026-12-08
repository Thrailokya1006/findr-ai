import { describe, expect, it } from 'vitest';
import {
  parseAndValidateGeminiJson,
  parseAndValidateSearchIntentJson,
  validateExtractedCharacteristics,
} from './aiValidation';

describe('parseAndValidateGeminiJson', () => {
  it('parses valid structured JSON and merges primary + secondary colors cleanly', () => {
    const raw = JSON.stringify({
      likelyCategory: 'electronics',
      primaryColor: 'Black',
      secondaryColors: ['Silver', 'black'],
      brandOrText: 'Sony',
      shape: 'Over-ear headphones',
      material: 'Matte plastic',
      distinctiveMarks: ['Lightning sticker'],
      accessories: ['Grey hard case'],
      tags: ['Sony', 'Headphones'],
      imageOrigin: 'photograph',
      imageOriginNote: 'Appears to be a natural indoor photo.',
      confidenceNote: 'Clear lighting and readable brand logo.',
      summary: 'Black Sony wireless headphones with grey case.',
      analysisConfidence: 'high',
    });

    const parsed = parseAndValidateGeminiJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.likelyCategory).toBe('electronics');
      expect(parsed.data.colors).toEqual(['black', 'silver']);
      expect(parsed.data.brandOrText).toBe('Sony');
      expect(parsed.data.material).toBe('Matte plastic');
      expect(parsed.data.imageOrigin).toBe('photograph');
      expect(parsed.data.imageOriginNote).toMatch(/never proof of authenticity/i);
      expect(parsed.data.tags).toEqual(['sony', 'headphones']);
    }
  });

  it('strips markdown code fences if a model wraps JSON output', () => {
    const fenced = '```json\n{"likelyCategory":"keys","imageOrigin":"uncertain"}\n```';
    const parsed = parseAndValidateGeminiJson(fenced);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.likelyCategory).toBe('keys');
      expect(parsed.data.imageOrigin).toBe('uncertain');
    }
  });

  it('normalizes invented placeholder brands like "Unknown" or "N/A" to null', () => {
    const parsed = validateExtractedCharacteristics({
      likelyCategory: 'wallet_id',
      brandOrText: 'Unknown',
      shape: 'N/A',
      material: 'None',
      imageOrigin: 'synthetic_looking',
      distinctiveMarks: ['None', 'Embossed corner'],
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.brandOrText).toBeNull();
    expect(parsed?.shape).toBeNull();
    expect(parsed?.material).toBeNull();
    expect(parsed?.distinctiveMarks).toEqual(['Embossed corner']);
    expect(parsed?.imageOriginNote).toMatch(/never proof of authenticity/i);
  });

  it('handles malformed JSON, empty responses, and invalid root types gracefully', () => {
    expect(parseAndValidateGeminiJson('')).toEqual({
      ok: false,
      error: 'Gemini returned an empty response.',
    });

    expect(parseAndValidateGeminiJson('{bad json')).toEqual({
      ok: false,
      error: 'Gemini returned malformed JSON that could not be parsed.',
    });

    expect(parseAndValidateGeminiJson('["array","not","object"]')).toEqual({
      ok: false,
      error: 'Gemini JSON response did not match the expected object structure.',
    });
  });

  it('falls back safely on invalid enums or missing fields', () => {
    const parsed = validateExtractedCharacteristics({
      likelyCategory: 'spaceship',
      imageOrigin: '100% real camera proof',
      analysisConfidence: 'certain',
      colors: [123, 'Navy'],
    });

    expect(parsed?.likelyCategory).toBe('unknown');
    expect(parsed?.imageOrigin).toBe('uncertain');
    expect(parsed?.analysisConfidence).toBe('low');
    expect(parsed?.colors).toEqual(['navy']);
  });
});

describe('parseAndValidateSearchIntentJson', () => {
  it('validates search intent fields and sanitizes invalid dates or target types', () => {
    const raw = JSON.stringify({
      likelyCategory: 'bag_luggage',
      primaryColor: 'Black',
      secondaryColors: [],
      inferredTargetType: 'found',
      inferredLocation: 'Central Library',
      inferredDate: '2026-12-05',
      keywords: ['backpack', 'black'],
      imageOrigin: 'uncertain',
      summary: 'Black backpack near library.',
    });

    const parsed = parseAndValidateSearchIntentJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.inferredTargetType).toBe('found');
      expect(parsed.data.inferredLocation).toBe('Central Library');
      expect(parsed.data.inferredDate).toBe('2026-12-05');
      expect(parsed.data.keywords).toEqual(['backpack', 'black']);
    }

    const badDate = parseAndValidateSearchIntentJson(
      JSON.stringify({
        likelyCategory: 'keys',
        inferredTargetType: 'invalid_type',
        inferredDate: 'yesterday',
      }),
    );
    expect(badDate.ok).toBe(true);
    if (badDate.ok) {
      expect(badDate.data.inferredTargetType).toBeNull();
      expect(badDate.data.inferredDate).toBeNull();
    }
  });
});
