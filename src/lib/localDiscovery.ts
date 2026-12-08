import type {
  ExtractedCharacteristics,
  ItemCategory,
  ItemReport,
  MatchCandidate,
  ReportType,
} from '../types';
import type { ParsedSearchIntent } from '../utils/aiValidation';
import { findRankedMatches } from './matchingEngine';

const KNOWN_COLORS = [
  'black',
  'white',
  'grey',
  'gray',
  'silver',
  'navy',
  'blue',
  'red',
  'green',
  'brown',
  'tan',
  'gold',
  'pink',
  'purple',
  'yellow',
  'orange',
] as const;

const KNOWN_BRANDS = [
  'sony',
  'apple',
  'samsung',
  'fossil',
  'hydro flask',
  'herschel',
  'nike',
  'bose',
  'anker',
  'dell',
  'lenovo',
] as const;

const CATEGORY_KEYWORDS: Array<{ category: ItemCategory; words: string[] }> = [
  {
    category: 'electronics',
    words: [
      'phone',
      'laptop',
      'headphone',
      'headphones',
      'earbuds',
      'airpods',
      'tablet',
      'camera',
      'charger',
    ],
  },
  {
    category: 'wallet_id',
    words: ['wallet', 'card', 'id', 'passport', 'purse', 'license'],
  },
  {
    category: 'keys',
    words: ['key', 'keys', 'keychain', 'carabiner', 'fob'],
  },
  {
    category: 'bag_luggage',
    words: ['bag', 'backpack', 'luggage', 'suitcase', 'tote', 'duffel'],
  },
  {
    category: 'jewelry_watch',
    words: ['watch', 'ring', 'bracelet', 'necklace', 'earring'],
  },
  {
    category: 'clothing_accessories',
    words: ['jacket', 'coat', 'hoodie', 'glasses', 'sunglasses', 'hat', 'scarf'],
  },
  {
    category: 'documents',
    words: ['notebook', 'book', 'folder', 'document', 'binder'],
  },
  {
    category: 'pets',
    words: ['dog', 'cat', 'collar', 'leash', 'pet'],
  },
];

const STOP_QUERY_WORDS = new Set([
  'the',
  'and',
  'near',
  'around',
  'lost',
  'found',
  'yesterday',
  'today',
  'with',
  'inside',
  'item',
  'looking',
  'for',
]);

function inferCategory(textLower: string): ItemCategory | 'unknown' {
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.words.some((word) => new RegExp(`\\b${word}\\b`, 'i').test(textLower))) {
      return entry.category;
    }
  }
  return 'unknown';
}

function inferColors(textLower: string): string[] {
  const matched = new Set<string>();
  for (const color of KNOWN_COLORS) {
    if (new RegExp(`\\b${color}\\b`, 'i').test(textLower)) {
      matched.add(color === 'gray' ? 'grey' : color);
    }
  }
  return [...matched];
}

function inferBrand(textLower: string): string | null {
  for (const brand of KNOWN_BRANDS) {
    if (textLower.includes(brand)) {
      return brand
        .split(' ')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
    }
  }
  return null;
}

function inferTargetType(textLower: string): ReportType | null {
  if (/\b(i\s+lost|lost\s+my|missing)\b/i.test(textLower)) {
    return 'found';
  }
  if (/\b(i\s+found|found\s+a|picked\s+up)\b/i.test(textLower)) {
    return 'lost';
  }
  return null;
}

function inferLocation(query: string): string | null {
  const match =
    /\b(?:near|at|by|in|outside|inside)\s+(?:the\s+)?([a-z0-9\s-]{3,36}?)(?=\s+(?:yesterday|today|on|last|around)\b|[,.!?]|$)/i.exec(
      query,
    );
  const candidate = match?.[1]?.trim();
  return candidate && candidate.length >= 3 ? candidate : null;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const base = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base)) {
    return isoDate;
  }
  return new Date(base + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

function inferDate(textLower: string, referenceDateIso: string): string | null {
  const explicitIso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(textLower)?.[1];
  if (explicitIso) {
    return explicitIso;
  }
  if (/\byesterday\b/.test(textLower)) {
    return shiftIsoDate(referenceDateIso, -1);
  }
  if (/\btoday\b/.test(textLower)) {
    return referenceDateIso;
  }
  return null;
}

/**
 * Local heuristic extraction used when Firebase AI Logic is not configured.
 */
export function extractLocalDiscoveryClues(
  description: string,
  imageFile: File | null,
): ExtractedCharacteristics {
  const combined = `${description} ${imageFile?.name ?? ''}`.toLowerCase();
  const likelyCategory = inferCategory(combined);
  const colors = inferColors(combined);
  const brandOrText = inferBrand(combined);

  const tokens = combined
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter(
      (t) =>
        t.length >= 3 &&
        !STOP_QUERY_WORDS.has(t) &&
        !KNOWN_COLORS.includes(t as (typeof KNOWN_COLORS)[number]),
    )
    .slice(0, 8);

  return {
    likelyCategory,
    colors,
    brandOrText,
    shape: null,
    material: null,
    distinctiveMarks: description.toLowerCase().includes('sticker')
      ? ['Possible sticker mentioned in query']
      : [],
    accessories: description.toLowerCase().includes('case') ? ['Protective case'] : [],
    imageOrigin: 'uncertain',
    imageOriginNote: imageFile
      ? 'Local heuristic fallback: visual image-origin assessment requires Gemini via Firebase AI Logic and is always an uncertain signal, never proof of authenticity.'
      : 'No image attached; clues derived from natural-language query.',
    confidenceNote:
      'Local heuristic fallback only (Gemini not connected). Review attributes before relying on results.',
    summary: description.trim() || `Image query (${imageFile?.name ?? 'uploaded photo'})`,
    tags: [...new Set(tokens)],
    analysisConfidence: colors.length > 0 || brandOrText ? 'medium' : 'low',
  };
}

export function parseLocalSearchIntent(
  query: string,
  imageFile: File | null,
  referenceDateIso: string = new Date().toISOString().slice(0, 10),
): ParsedSearchIntent {
  const characteristics = extractLocalDiscoveryClues(query, imageFile);
  const lower = query.toLowerCase();

  return {
    characteristics,
    inferredTargetType: inferTargetType(lower),
    inferredLocation: inferLocation(query),
    inferredDate: inferDate(lower, referenceDateIso),
    keywords: characteristics.tags,
  };
}

export function runLocalDiscoverySearch(
  description: string,
  imageFile: File | null,
  searchingForType: ReportType,
  reports: readonly ItemReport[],
  referenceDateIso: string = new Date().toISOString().slice(0, 10),
): {
  intent: ParsedSearchIntent;
  extracted: ExtractedCharacteristics;
  matches: MatchCandidate[];
} {
  const intent = parseLocalSearchIntent(description, imageFile, referenceDateIso);
  const effectiveTarget = intent.inferredTargetType ?? searchingForType;
  const sourceType: ReportType = effectiveTarget === 'found' ? 'lost' : 'found';

  const syntheticQueryReport: ItemReport = {
    id: '__discovery_query__',
    type: sourceType,
    status: 'open',
    title: intent.characteristics.summary.slice(0, 80),
    description: description.trim() || intent.characteristics.summary,
    category:
      intent.characteristics.likelyCategory === 'unknown'
        ? 'other'
        : intent.characteristics.likelyCategory,
    locationText: intent.inferredLocation ?? '',
    eventDate: intent.inferredDate ?? referenceDateIso,
    colors: intent.characteristics.colors,
    brand: intent.characteristics.brandOrText,
    tags: intent.characteristics.tags,
    imageUrl: null,
    imageStoragePath: null,
    imageHash: null,
    aiCharacteristics: intent.characteristics,
    reporterId: '__local_query__',
    reporterDisplayName: 'Query',
    hasVerificationQuestions: false,
    verificationPrompts: [],
    activeClaimId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const matches = findRankedMatches(syntheticQueryReport, reports);
  return { intent, extracted: intent.characteristics, matches };
}
