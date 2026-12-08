import type {
  AnalysisConfidence,
  ExtractedCharacteristics,
  ImageOriginAssessment,
  ItemCategory,
  ReportType,
} from '../types';
import { isValidIsoDate, VALID_CATEGORIES } from './validation';

const VALID_ORIGINS: readonly ImageOriginAssessment[] = [
  'photograph',
  'drawing_or_sketch',
  'synthetic_looking',
  'uncertain',
];

const VALID_CONFIDENCES: readonly AnalysisConfidence[] = ['high', 'medium', 'low'];

const PLACEHOLDER_UNKNOWN_VALUES = new Set([
  'unknown',
  'none',
  'n/a',
  'na',
  'null',
  'unidentified',
  'not visible',
  'not identifiable',
  'unbranded',
]);

const IMAGE_ORIGIN_SAFEGUARD_SUFFIX =
  'Visual appearance assessment only; never proof of authenticity or AI generation.';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanNullableText(value: unknown, maxLength = 120): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim().slice(0, maxLength);
  if (!trimmed || PLACEHOLDER_UNKNOWN_VALUES.has(trimmed.toLowerCase())) {
    return null;
  }
  return trimmed;
}

function cleanStringList(value: unknown, maxItems: number, lowercase = false): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];

  for (const entry of value) {
    if (typeof entry !== 'string') {
      continue;
    }
    const trimmed = entry.trim().slice(0, 60);
    if (!trimmed || PLACEHOLDER_UNKNOWN_VALUES.has(trimmed.toLowerCase())) {
      continue;
    }
    const normalized = lowercase ? trimmed.toLowerCase() : trimmed;
    const dedupeKey = normalized.toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    out.push(normalized);
    if (out.length >= maxItems) {
      break;
    }
  }
  return out;
}

function normalizeCategory(value: unknown): ItemCategory | 'unknown' {
  if (typeof value !== 'string') {
    return 'unknown';
  }
  const normalized = value.trim().toLowerCase();
  if (VALID_CATEGORIES.includes(normalized as ItemCategory)) {
    return normalized as ItemCategory;
  }
  return 'unknown';
}

function normalizeOrigin(value: unknown): ImageOriginAssessment {
  if (typeof value !== 'string') {
    return 'uncertain';
  }
  const normalized = value.trim().toLowerCase();
  if (VALID_ORIGINS.includes(normalized as ImageOriginAssessment)) {
    return normalized as ImageOriginAssessment;
  }
  return 'uncertain';
}

function normalizeConfidence(value: unknown): AnalysisConfidence {
  if (typeof value !== 'string') {
    return 'low';
  }
  const normalized = value.trim().toLowerCase();
  if (VALID_CONFIDENCES.includes(normalized as AnalysisConfidence)) {
    return normalized as AnalysisConfidence;
  }
  return 'low';
}

function stripMarkdownCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export function validateExtractedCharacteristics(
  raw: unknown,
): ExtractedCharacteristics | null {
  if (!isPlainObject(raw)) {
    return null;
  }

  const primaryColor = cleanNullableText(raw.primaryColor, 40);
  const secondaryColors = cleanStringList(raw.secondaryColors, 5, true);
  const flatColors = cleanStringList(raw.colors, 6, true);
  const combinedColors = Array.from(
    new Set([
      ...(primaryColor ? [primaryColor.toLowerCase()] : []),
      ...secondaryColors,
      ...flatColors,
    ]),
  ).slice(0, 6);

  const imageOrigin = normalizeOrigin(raw.imageOrigin);
  const rawOriginNote = cleanNullableText(raw.imageOriginNote, 200);
  const imageOriginNote = rawOriginNote
    ? `${rawOriginNote} (${IMAGE_ORIGIN_SAFEGUARD_SUFFIX})`
    : IMAGE_ORIGIN_SAFEGUARD_SUFFIX;

  const summary =
    cleanNullableText(raw.summary, 280) ??
    'Visual summary unavailable; please verify item details manually.';

  const confidenceNote =
    cleanNullableText(raw.confidenceNote, 240) ??
    'AI attributes are uncertain estimates; review and edit before saving.';

  return {
    likelyCategory: normalizeCategory(raw.likelyCategory),
    colors: combinedColors,
    brandOrText: cleanNullableText(raw.brandOrText, 60),
    shape: cleanNullableText(raw.shape, 100),
    material: cleanNullableText(raw.material, 80),
    distinctiveMarks: cleanStringList(raw.distinctiveMarks, 8),
    accessories: cleanStringList(raw.accessories, 8),
    imageOrigin,
    imageOriginNote,
    confidenceNote,
    summary,
    tags: cleanStringList(raw.tags, 10, true),
    analysisConfidence: normalizeConfidence(raw.analysisConfidence),
  };
}

export function parseAndValidateGeminiJson(
  rawText: string,
): { ok: true; data: ExtractedCharacteristics } | { ok: false; error: string } {
  const cleaned = stripMarkdownCodeFence(rawText);
  if (!cleaned) {
    return { ok: false, error: 'Gemini returned an empty response.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: 'Gemini returned malformed JSON that could not be parsed.',
    };
  }

  const validated = validateExtractedCharacteristics(parsed);
  if (!validated) {
    return {
      ok: false,
      error: 'Gemini JSON response did not match the expected object structure.',
    };
  }

  return { ok: true, data: validated };
}

export interface ParsedSearchIntent {
  characteristics: ExtractedCharacteristics;
  inferredTargetType: ReportType | null;
  inferredLocation: string | null;
  inferredDate: string | null;
  keywords: string[];
}

export function parseAndValidateSearchIntentJson(
  rawText: string,
): { ok: true; data: ParsedSearchIntent } | { ok: false; error: string } {
  const cleaned = stripMarkdownCodeFence(rawText);
  if (!cleaned) {
    return { ok: false, error: 'Gemini returned an empty search-intent response.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: 'Gemini returned malformed JSON for search intent.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: 'Gemini search-intent response did not match the expected object structure.',
    };
  }

  const characteristics = validateExtractedCharacteristics(parsed);
  if (!characteristics) {
    return {
      ok: false,
      error: 'Could not validate search attributes from Gemini response.',
    };
  }

  const rawTarget = cleanNullableText(parsed.inferredTargetType, 16)?.toLowerCase();
  const inferredTargetType: ReportType | null =
    rawTarget === 'lost' || rawTarget === 'found' ? rawTarget : null;

  const rawDate = cleanNullableText(parsed.inferredDate, 16);
  const inferredDate = rawDate && isValidIsoDate(rawDate) ? rawDate : null;

  const inferredLocation = cleanNullableText(parsed.inferredLocation, 80);
  const keywords = cleanStringList(parsed.keywords ?? parsed.tags, 10, true);

  return {
    ok: true,
    data: {
      characteristics,
      inferredTargetType,
      inferredLocation,
      inferredDate,
      keywords,
    },
  };
}
