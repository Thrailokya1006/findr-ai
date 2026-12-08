import { UPLOAD_CONSTRAINTS } from '../config/scoring';
import type {
  ExtractedCharacteristics,
  ItemCategory,
  ItemReport,
  ItemStatus,
  ReportType,
  SearchFilters,
} from '../types';
import { validateExtractedCharacteristics } from './aiValidation';

export interface ReportFormValues {
  type: ReportType;
  title: string;
  description: string;
  category: ItemCategory;
  locationText: string;
  eventDate: string;
  colorsText: string;
  brand: string;
  tagsText: string;
}

export type ReportFieldName =
  | 'title'
  | 'description'
  | 'category'
  | 'locationText'
  | 'eventDate'
  | 'colorsText'
  | 'brand'
  | 'tagsText'
  | 'image';

export type ReportValidationErrors = Partial<Record<ReportFieldName, string>>;

export interface ValidatedReportPayload {
  type: ReportType;
  title: string;
  description: string;
  category: ItemCategory;
  locationText: string;
  eventDate: string;
  colors: string[];
  brand: string | null;
  tags: string[];
  aiCharacteristics: ExtractedCharacteristics | null;
}

export const VALID_CATEGORIES: readonly ItemCategory[] = [
  'electronics',
  'wallet_id',
  'keys',
  'bag_luggage',
  'jewelry_watch',
  'clothing_accessories',
  'documents',
  'pets',
  'other',
];

const VALID_STATUSES: readonly ItemStatus[] = [
  'open',
  'claim_pending',
  'returned',
  'archived',
];

const VALID_TYPES: readonly ReportType[] = ['lost', 'found'];

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const TITLE_MIN = 3;
const TITLE_MAX = 100;
const DESCRIPTION_MIN = 10;
const DESCRIPTION_MAX = 1500;
const LOCATION_MIN = 2;
const LOCATION_MAX = 120;
const BRAND_MAX = 60;
const MAX_COLORS = 6;
const MAX_TAGS = 10;

export function normalizeCsvTokens(raw: string, maxItems: number): string[] {
  const seen = new Set<string>();
  const tokens: string[] = [];

  for (const part of raw.split(',')) {
    const cleaned = part.trim().toLowerCase();
    if (!cleaned || seen.has(cleaned)) {
      continue;
    }
    seen.add(cleaned);
    tokens.push(cleaned);
    if (tokens.length >= maxItems) {
      break;
    }
  }

  return tokens;
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  return parsed.toISOString().startsWith(value);
}

export function validateImageFile(file: File | null): string | null {
  if (!file) {
    return null;
  }

  const allowedTypes: readonly string[] = UPLOAD_CONSTRAINTS.allowedMimeTypes;
  if (!allowedTypes.includes(file.type)) {
    return 'Please upload a JPEG, PNG, or WebP image.';
  }

  if (file.size <= 0) {
    return 'The selected image file appears to be empty.';
  }

  if (file.size > UPLOAD_CONSTRAINTS.maxFileSizeBytes) {
    const maxMb = Math.round(UPLOAD_CONSTRAINTS.maxFileSizeBytes / (1024 * 1024));
    return `Image size must be ${String(maxMb)} MB or smaller.`;
  }

  return null;
}

export function validateReportForm(
  values: ReportFormValues,
  imageFile: File | null,
  todayIsoDate: string = new Date().toISOString().slice(0, 10),
): {
  valid: boolean;
  errors: ReportValidationErrors;
  payload: ValidatedReportPayload | null;
} {
  const errors: ReportValidationErrors = {};

  const title = values.title.trim();
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) {
    errors.title = `Title must be between ${String(TITLE_MIN)} and ${String(TITLE_MAX)} characters.`;
  }

  const description = values.description.trim();
  if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
    errors.description = `Description must be between ${String(DESCRIPTION_MIN)} and ${String(DESCRIPTION_MAX)} characters.`;
  }

  if (!VALID_CATEGORIES.includes(values.category)) {
    errors.category = 'Select a valid item category.';
  }

  const locationText = values.locationText.trim();
  if (locationText.length < LOCATION_MIN || locationText.length > LOCATION_MAX) {
    errors.locationText = `Location must be between ${String(LOCATION_MIN)} and ${String(LOCATION_MAX)} characters.`;
  }

  if (!isValidIsoDate(values.eventDate)) {
    errors.eventDate = 'Enter a valid date (YYYY-MM-DD).';
  } else if (values.eventDate > todayIsoDate) {
    errors.eventDate = 'Event date cannot be in the future.';
  }

  const brandTrimmed = values.brand.trim();
  if (brandTrimmed.length > BRAND_MAX) {
    errors.brand = `Brand or label must be ${String(BRAND_MAX)} characters or fewer.`;
  }

  const rawColors = values.colorsText
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (rawColors.length > MAX_COLORS) {
    errors.colorsText = `Enter at most ${String(MAX_COLORS)} colors separated by commas.`;
  }

  const rawTags = values.tagsText
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (rawTags.length > MAX_TAGS) {
    errors.tagsText = `Enter at most ${String(MAX_TAGS)} tags separated by commas.`;
  }

  const imageError = validateImageFile(imageFile);
  if (imageError) {
    errors.image = imageError;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors, payload: null };
  }

  return {
    valid: true,
    errors: {},
    payload: {
      type: values.type,
      title,
      description,
      category: values.category,
      locationText,
      eventDate: values.eventDate,
      colors: normalizeCsvTokens(values.colorsText, MAX_COLORS),
      brand: brandTrimmed || null,
      tags: normalizeCsvTokens(values.tagsText, MAX_TAGS),
      aiCharacteristics: null,
    },
  };
}

export function sanitizeFileName(fileName: string): string {
  const baseName = fileName.replace(/^.*[\\/]/, '');
  const cleaned = baseName
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.-]+/, '')
    .slice(0, 64);
  return cleaned || 'item-photo.jpg';
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asSafeImageUrl(value: unknown): string | null {
  const normalized = asNullableString(value);
  if (!normalized) {
    return null;
  }

  if (
    normalized.startsWith('https://') ||
    normalized.startsWith('http://localhost') ||
    normalized.startsWith('blob:') ||
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(normalized)
  ) {
    return normalized;
  }

  return null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Runtime-validated mapper from raw Firestore document data into an ItemReport.
 * Intentionally strips any unexpected sensitive fields.
 */
export function mapFirestoreReportDoc(id: string, raw: unknown): ItemReport | null {
  if (!isRecord(raw)) {
    return null;
  }

  const rawType = asString(raw.type);
  const rawCategory = asString(raw.category);
  const rawStatus = asString(raw.status, 'open');

  if (!VALID_TYPES.includes(rawType as ReportType)) {
    return null;
  }

  const category: ItemCategory = VALID_CATEGORIES.includes(rawCategory as ItemCategory)
    ? (rawCategory as ItemCategory)
    : 'other';

  const status: ItemStatus = VALID_STATUSES.includes(rawStatus as ItemStatus)
    ? (rawStatus as ItemStatus)
    : 'open';

  const promptsRaw = Array.isArray(raw.verificationPrompts)
    ? raw.verificationPrompts
    : [];
  const verificationPrompts = promptsRaw
    .filter(isRecord)
    .map((entry) => ({
      id: asString(entry.id),
      prompt: asString(entry.prompt),
      ...(typeof entry.hint === 'string' ? { hint: entry.hint } : {}),
    }))
    .filter((entry) => entry.id.length > 0 && entry.prompt.length > 0);

  return {
    id,
    type: rawType as ReportType,
    status,
    title: asString(raw.title, 'Untitled report'),
    description: asString(raw.description),
    category,
    locationText: asString(raw.locationText, 'Unknown location'),
    eventDate: asString(raw.eventDate),
    colors: asStringArray(raw.colors),
    brand: asNullableString(raw.brand),
    tags: asStringArray(raw.tags),
    imageUrl: asSafeImageUrl(raw.imageUrl),
    imageStoragePath: asNullableString(raw.imageStoragePath),
    imageHash: asNullableString(raw.imageHash),
    aiCharacteristics: validateExtractedCharacteristics(raw.aiCharacteristics),
    reporterId: asString(raw.reporterId),
    reporterDisplayName: asString(raw.reporterDisplayName, 'Community Member'),
    hasVerificationQuestions: Boolean(raw.hasVerificationQuestions),
    verificationPrompts,
    activeClaimId: asNullableString(raw.activeClaimId),
    createdAt: asString(raw.createdAt),
    updatedAt: asString(raw.updatedAt),
  };
}

export function filterReports(
  reports: readonly ItemReport[],
  filters: SearchFilters,
): ItemReport[] {
  const queryTerm = filters.query.trim().toLowerCase();
  const locationTerm = filters.location.trim().toLowerCase();

  return reports.filter((report) => {
    if (!filters.includeReturned && report.status === 'returned') {
      return false;
    }

    if (filters.type !== 'all' && report.type !== filters.type) {
      return false;
    }

    if (filters.category !== 'all' && report.category !== filters.category) {
      return false;
    }

    if (locationTerm && !report.locationText.toLowerCase().includes(locationTerm)) {
      return false;
    }

    if (filters.dateFrom && report.eventDate < filters.dateFrom) {
      return false;
    }

    if (filters.dateTo && report.eventDate > filters.dateTo) {
      return false;
    }

    if (queryTerm) {
      const searchable = [
        report.title,
        report.description,
        report.brand ?? '',
        report.locationText,
        ...report.colors,
        ...report.tags,
      ]
        .join(' ')
        .toLowerCase();

      if (!searchable.includes(queryTerm)) {
        return false;
      }
    }

    return true;
  });
}
