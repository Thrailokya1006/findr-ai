import {
  getGenerativeModel,
  Schema,
  type AI,
  type GenerativeModel,
  type Part,
} from 'firebase/ai';
import { getFirebaseServices } from '../config/firebase';
import type { ExtractedCharacteristics } from '../types';
import {
  parseAndValidateGeminiJson,
  parseAndValidateSearchIntentJson,
  type ParsedSearchIntent,
} from '../utils/aiValidation';
import { computeBlobSha256, prepareImageForUpload } from '../utils/imageProcessor';
import { VALID_CATEGORIES, validateImageFile } from '../utils/validation';

export const GEMINI_MODEL_NAME = 'gemini-2.5-flash';
export const GEMINI_REQUEST_TIMEOUT_MS = 25_000;
const MAX_CACHE_ENTRIES = 25;

export type GeminiErrorCode =
  | 'NOT_CONFIGURED'
  | 'EMPTY_INPUT'
  | 'INVALID_IMAGE'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'INVALID_RESPONSE'
  | 'API_ERROR';

export class GeminiServiceError extends Error {
  readonly code: GeminiErrorCode;

  constructor(code: GeminiErrorCode, message: string) {
    super(message);
    this.name = 'GeminiServiceError';
    this.code = code;
  }
}

export interface AnalyzeItemInput {
  imageFile: File | null;
  description?: string;
  signal?: AbortSignal;
  forceRefresh?: boolean;
}

export interface GeminiAnalysisResult {
  characteristics: ExtractedCharacteristics;
  imageHash: string | null;
  fromCache: boolean;
  model: string;
}

const ITEM_EXTRACTION_SCHEMA = Schema.object({
  properties: {
    likelyCategory: Schema.enumString({
      enum: [...VALID_CATEGORIES, 'unknown'],
      description: 'Most likely lost-and-found item category, or unknown if unclear.',
    }),
    primaryColor: Schema.string({
      nullable: true,
      description: 'Primary visible color of the item, or null if unclear.',
    }),
    secondaryColors: Schema.array({
      items: Schema.string(),
      description: 'Additional secondary colors clearly visible on the item.',
    }),
    brandOrText: Schema.string({
      nullable: true,
      description:
        'Visible brand name or printed text ONLY if clearly readable; otherwise null.',
    }),
    shape: Schema.string({
      nullable: true,
      description: 'Brief physical shape/form description when reasonably inferable.',
    }),
    material: Schema.string({
      nullable: true,
      description:
        'Likely surface material (e.g. leather, matte plastic, metal) if inferable.',
    }),
    distinctiveMarks: Schema.array({
      items: Schema.string(),
      description: 'Visible scratches, stickers, patterns, dents, or unique marks.',
    }),
    accessories: Schema.array({
      items: Schema.string(),
      description: 'Attached accessories such as cases, straps, keyrings, or cables.',
    }),
    tags: Schema.array({
      items: Schema.string(),
      description: 'Concise lowercase search keywords for matching.',
    }),
    imageOrigin: Schema.enumString({
      enum: ['photograph', 'drawing_or_sketch', 'synthetic_looking', 'uncertain'],
      description:
        'Uncertain visual appearance classification; never proof of authenticity.',
    }),
    imageOriginNote: Schema.string({
      description:
        'Short observation about visual appearance while acknowledging uncertainty.',
    }),
    confidenceNote: Schema.string({
      description: 'Brief note describing certainty, lighting, occlusion, or ambiguity.',
    }),
    summary: Schema.string({
      description: 'Objective 1-sentence visual description of the item.',
    }),
    analysisConfidence: Schema.enumString({
      enum: ['high', 'medium', 'low'],
      description: 'Overall confidence level based on image clarity and ambiguity.',
    }),
  },
  required: [
    'likelyCategory',
    'secondaryColors',
    'distinctiveMarks',
    'accessories',
    'tags',
    'imageOrigin',
    'imageOriginNote',
    'confidenceNote',
    'summary',
    'analysisConfidence',
  ],
});

const SEARCH_INTENT_SCHEMA = Schema.object({
  properties: {
    likelyCategory: Schema.enumString({
      enum: [...VALID_CATEGORIES, 'unknown'],
    }),
    primaryColor: Schema.string({ nullable: true }),
    secondaryColors: Schema.array({ items: Schema.string() }),
    brandOrText: Schema.string({ nullable: true }),
    shape: Schema.string({ nullable: true }),
    material: Schema.string({ nullable: true }),
    distinctiveMarks: Schema.array({ items: Schema.string() }),
    accessories: Schema.array({ items: Schema.string() }),
    tags: Schema.array({ items: Schema.string() }),
    keywords: Schema.array({ items: Schema.string() }),
    inferredTargetType: Schema.enumString({
      enum: ['found', 'lost', 'unknown'],
      description:
        'Use "found" if the user says they lost an item, "lost" if they found an item, or "unknown" if unclear.',
    }),
    inferredLocation: Schema.string({
      nullable: true,
      description: 'Location mentioned in the search query, or null.',
    }),
    inferredDate: Schema.string({
      nullable: true,
      description: 'ISO date YYYY-MM-DD inferred from query if mentioned, or null.',
    }),
    imageOrigin: Schema.enumString({
      enum: ['photograph', 'drawing_or_sketch', 'synthetic_looking', 'uncertain'],
    }),
    imageOriginNote: Schema.string(),
    confidenceNote: Schema.string(),
    summary: Schema.string(),
    analysisConfidence: Schema.enumString({
      enum: ['high', 'medium', 'low'],
    }),
  },
  required: [
    'likelyCategory',
    'secondaryColors',
    'distinctiveMarks',
    'accessories',
    'tags',
    'keywords',
    'inferredTargetType',
    'imageOrigin',
    'imageOriginNote',
    'confidenceNote',
    'summary',
    'analysisConfidence',
  ],
});

const SYSTEM_INSTRUCTION = [
  'You are an objective visual assistant for a lost-and-found system (FINDR.AI).',
  'Extract ONLY attributes supported by visual evidence or the provided item description.',
  'Never invent brands, serial numbers, text, or identifying features that are not clearly visible.',
  'Return null for unknown scalar fields and [] for empty arrays.',
  'For imageOrigin, give an uncertain visual assessment only (photograph, drawing_or_sketch, synthetic_looking, or uncertain). Never claim proof that an image is authentic or AI-generated.',
  'Do not include personal names, emails, or phone numbers in the output.',
].join(' ');

const analysisCache = new Map<string, GeminiAnalysisResult>();

const searchIntentCache = new Map<string, DiscoverySearchIntentResult>();

export interface DiscoverySearchIntentResult {
  intent: ParsedSearchIntent;
  imageHash: string | null;
  fromCache: boolean;
  model: string;
}

export function clearGeminiAnalysisCache(): void {
  analysisCache.clear();
  searchIntentCache.clear();
}

/**
 * Strips common PII patterns (emails, phone-like sequences) before sending
 * optional item descriptions to Gemini.
 */
export function sanitizeDescriptionForAi(rawDescription: string): string {
  return rawDescription
    .trim()
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/(?:\+?\d[\d\s\-()]{6,}\d)/g, '[redacted-number]')
    .slice(0, 600);
}

async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIndex = result.indexOf(',');
        if (commaIndex === -1) {
          reject(new Error('Failed to encode image as base64.'));
          return;
        }
        resolve(result.slice(commaIndex + 1));
      };
      reader.onerror = () => {
        reject(new Error('Could not read image data for AI analysis.'));
      };
      reader.readAsDataURL(blob);
    });
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export interface GeminiServiceDeps {
  getAiInstance?: () => AI | null;
  getModel?: (ai: AI) => Pick<GenerativeModel, 'generateContent'>;
  timeoutMs?: number;
}

function defaultGetAi(): AI | null {
  return getFirebaseServices()?.ai ?? null;
}

function defaultGetModel(ai: AI): Pick<GenerativeModel, 'generateContent'> {
  return getGenerativeModel(ai, {
    model: GEMINI_MODEL_NAME,
    systemInstruction: SYSTEM_INSTRUCTION,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: ITEM_EXTRACTION_SCHEMA,
    },
  });
}

function writeCache(key: string, value: GeminiAnalysisResult): void {
  if (analysisCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = analysisCache.keys().next().value;
    if (oldestKey) {
      analysisCache.delete(oldestKey);
    }
  }
  analysisCache.set(key, value);
}

function mapCaughtError(error: unknown, timedOut: boolean): GeminiServiceError {
  if (error instanceof GeminiServiceError) {
    return error;
  }

  if (timedOut) {
    return new GeminiServiceError(
      'TIMEOUT',
      'Gemini image analysis timed out. Please retry.',
    );
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return new GeminiServiceError('CANCELLED', 'Image analysis was cancelled.');
  }

  const rawMessage = error instanceof Error ? error.message : 'Gemini request failed.';
  if (/timeout|deadline/i.test(rawMessage)) {
    return new GeminiServiceError(
      'TIMEOUT',
      'Gemini image analysis timed out. Please retry.',
    );
  }

  return new GeminiServiceError(
    'API_ERROR',
    'Gemini image analysis failed. Check Firebase AI Logic configuration and network connectivity.',
  );
}

export async function analyzeItemWithGemini(
  input: AnalyzeItemInput,
  deps: GeminiServiceDeps = {},
): Promise<GeminiAnalysisResult> {
  const sanitizedDescription = sanitizeDescriptionForAi(input.description ?? '');

  if (!input.imageFile && !sanitizedDescription) {
    throw new GeminiServiceError(
      'EMPTY_INPUT',
      'Upload an item image or enter a description before running AI analysis.',
    );
  }

  if (input.imageFile) {
    const fileError = validateImageFile(input.imageFile);
    if (fileError) {
      throw new GeminiServiceError('INVALID_IMAGE', fileError);
    }
  }

  const ai = (deps.getAiInstance ?? defaultGetAi)();
  if (!ai) {
    throw new GeminiServiceError(
      'NOT_CONFIGURED',
      'Firebase AI Logic is not configured yet. Add your Firebase project credentials in .env.local and enable AI Logic in Firebase Console.',
    );
  }

  let imageHash: string | null = null;
  let imagePart: Part | null = null;

  if (input.imageFile) {
    const processed = await prepareImageForUpload(input.imageFile);
    imageHash = processed.sha256Hex || (await computeBlobSha256(processed.blob));
    const base64Data = await blobToBase64(processed.blob);
    imagePart = {
      type: 'inlineData',
      inlineData: {
        data: base64Data,
        mimeType: processed.contentType,
      },
    };
  }

  const cacheKey = `${imageHash ?? 'no-image'}::${sanitizedDescription.toLowerCase()}`;
  if (!input.forceRefresh) {
    const cached = analysisCache.get(cacheKey);
    if (cached) {
      return { ...cached, fromCache: true };
    }
  }

  const promptLines = [
    'Analyze this lost-and-found item and return the structured JSON fields.',
  ];
  if (sanitizedDescription) {
    promptLines.push(
      `User item description (optional context): "${sanitizedDescription}"`,
    );
  }

  const parts: Array<string | Part> = [promptLines.join('\n')];
  if (imagePart) {
    parts.push(imagePart);
  }

  const timeoutMs = deps.timeoutMs ?? GEMINI_REQUEST_TIMEOUT_MS;
  const timeoutController = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    timeoutController.abort();
  };
  if (input.signal) {
    if (input.signal.aborted) {
      throw new GeminiServiceError('CANCELLED', 'Image analysis was cancelled.');
    }
    input.signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, timeoutMs);

  try {
    const model = (deps.getModel ?? defaultGetModel)(ai);
    const response = await model.generateContent(parts, {
      timeout: timeoutMs,
      signal: timeoutController.signal,
    });
    const rawText = response.response.text();
    const parsed = parseAndValidateGeminiJson(rawText);

    if (!parsed.ok) {
      throw new GeminiServiceError('INVALID_RESPONSE', parsed.error);
    }

    const result: GeminiAnalysisResult = {
      characteristics: parsed.data,
      imageHash,
      fromCache: false,
      model: GEMINI_MODEL_NAME,
    };

    writeCache(cacheKey, result);
    return result;
  } catch (error) {
    throw mapCaughtError(error, timedOut);
  } finally {
    globalThis.clearTimeout(timer);
    input.signal?.removeEventListener('abort', onCallerAbort);
  }
}

export async function parseDiscoveryQueryWithGemini(
  input: AnalyzeItemInput & { referenceDateIso?: string },
  deps: GeminiServiceDeps = {},
): Promise<DiscoverySearchIntentResult> {
  const sanitizedQuery = sanitizeDescriptionForAi(input.description ?? '');

  if (!input.imageFile && !sanitizedQuery) {
    throw new GeminiServiceError(
      'EMPTY_INPUT',
      'Enter a search query or upload an image before running AI Discovery.',
    );
  }

  if (input.imageFile) {
    const fileError = validateImageFile(input.imageFile);
    if (fileError) {
      throw new GeminiServiceError('INVALID_IMAGE', fileError);
    }
  }

  const ai = (deps.getAiInstance ?? defaultGetAi)();
  if (!ai) {
    throw new GeminiServiceError(
      'NOT_CONFIGURED',
      'Firebase AI Logic is not configured yet. Add your Firebase project credentials in .env.local and enable AI Logic in Firebase Console.',
    );
  }

  let imageHash: string | null = null;
  let imagePart: Part | null = null;

  if (input.imageFile) {
    const processed = await prepareImageForUpload(input.imageFile);
    imageHash = processed.sha256Hex || (await computeBlobSha256(processed.blob));
    const base64Data = await blobToBase64(processed.blob);
    imagePart = {
      type: 'inlineData',
      inlineData: {
        data: base64Data,
        mimeType: processed.contentType,
      },
    };
  }

  const referenceDate = input.referenceDateIso ?? new Date().toISOString().slice(0, 10);
  const cacheKey = `${imageHash ?? 'no-image'}::${sanitizedQuery.toLowerCase()}::${referenceDate}`;
  if (!input.forceRefresh) {
    const cached = searchIntentCache.get(cacheKey);
    if (cached) {
      return { ...cached, fromCache: true };
    }
  }

  const promptLines = [
    `Reference today date (ISO): ${referenceDate}.`,
    'Extract structured lost-and-found search intent and item attributes from this search request.',
    'Do not fabricate brands or identifying features. Return null when unknown.',
  ];
  if (sanitizedQuery) {
    promptLines.push(`Search query: "${sanitizedQuery}"`);
  }

  const parts: Array<string | Part> = [promptLines.join('\n')];
  if (imagePart) {
    parts.push(imagePart);
  }

  const timeoutMs = deps.timeoutMs ?? GEMINI_REQUEST_TIMEOUT_MS;
  const timeoutController = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    timeoutController.abort();
  };
  if (input.signal) {
    if (input.signal.aborted) {
      throw new GeminiServiceError('CANCELLED', 'Discovery search was cancelled.');
    }
    input.signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, timeoutMs);

  try {
    const model =
      deps.getModel?.(ai) ??
      getGenerativeModel(ai, {
        model: GEMINI_MODEL_NAME,
        systemInstruction: SYSTEM_INSTRUCTION,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: SEARCH_INTENT_SCHEMA,
        },
      });

    const response = await model.generateContent(parts, {
      timeout: timeoutMs,
      signal: timeoutController.signal,
    });
    const parsed = parseAndValidateSearchIntentJson(response.response.text());

    if (!parsed.ok) {
      throw new GeminiServiceError('INVALID_RESPONSE', parsed.error);
    }

    const result: DiscoverySearchIntentResult = {
      intent: parsed.data,
      imageHash,
      fromCache: false,
      model: GEMINI_MODEL_NAME,
    };

    if (searchIntentCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = searchIntentCache.keys().next().value;
      if (oldest) {
        searchIntentCache.delete(oldest);
      }
    }
    searchIntentCache.set(cacheKey, result);
    return result;
  } catch (error) {
    throw mapCaughtError(error, timedOut);
  } finally {
    globalThis.clearTimeout(timer);
    input.signal?.removeEventListener('abort', onCallerAbort);
  }
}
