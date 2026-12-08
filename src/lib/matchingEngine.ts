import { QUERY_LIMITS, SCORE_THRESHOLDS, SCORING_WEIGHTS } from '../config/scoring';
import type {
  ItemReport,
  MatchCandidate,
  MatchReason,
  MatchStrengthLabel,
  ReasonStatus,
} from '../types';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'near',
  'from',
  'into',
  'this',
  'that',
  'lost',
  'found',
  'item',
  'case',
  'have',
  'has',
  'was',
  'were',
]);

const UNKNOWN_PLACEHOLDERS = new Set([
  'unknown',
  'none',
  'n/a',
  'na',
  'unidentified',
  'unspecified',
]);

export interface CandidateFilterOptions {
  requireSameCategory?: boolean;
  maxDateSpreadDays?: number;
  locationHint?: string;
  limit?: number;
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((token) => token.trim())
      .filter((token) => token.length >= 2 && !STOP_WORDS.has(token)),
  );
}

function intersection(a: ReadonlySet<string>, b: ReadonlySet<string>): string[] {
  const hits: string[] = [];
  for (const token of a) {
    if (b.has(token)) {
      hits.push(token);
    }
  }
  return hits;
}

function overlapRatio(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  const hits = intersection(a, b).length;
  return hits / Math.max(a.size, b.size);
}

function cleanScalar(value: string | null | undefined): string {
  const trimmed = value?.trim().toLowerCase() ?? '';
  if (!trimmed || UNKNOWN_PLACEHOLDERS.has(trimmed)) {
    return '';
  }
  return trimmed;
}

function cleanTokens(values: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const val of values) {
    const cleaned = cleanScalar(val);
    if (cleaned) {
      set.add(cleaned);
    }
  }
  return set;
}

export function buildCanonicalMatchKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

function parseIsoDateMs(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null;
  }
  const parsed = Date.parse(`${isoDate}T00:00:00Z`);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Stage 1: Candidate filtering.
 * Keeps opposite-type, active/eligible reports, deduplicates pairs, enforces optional
 * category/date/location constraints, and caps pool size to avoid excessive reads.
 */
export function filterMatchCandidates(
  source: ItemReport,
  pool: readonly ItemReport[],
  options: CandidateFilterOptions = {},
): ItemReport[] {
  const maxDateSpreadDays =
    options.maxDateSpreadDays ?? SCORE_THRESHOLDS.stage1MaxDateSpreadDays;
  const maxResults = options.limit ?? QUERY_LIMITS.maxCandidatePoolSize;
  const locationHint = options.locationHint?.trim().toLowerCase() ?? '';
  const sourceTime = parseIsoDateMs(source.eventDate);
  const seenKeys = new Set<string>();
  const eligible: ItemReport[] = [];

  for (const candidate of pool) {
    if (candidate.id === source.id || candidate.type === source.type) {
      continue;
    }

    if (candidate.status !== 'open' && candidate.status !== 'claim_pending') {
      continue;
    }

    if (
      options.requireSameCategory &&
      source.category !== 'other' &&
      candidate.category !== 'other' &&
      candidate.category !== source.category
    ) {
      continue;
    }

    if (locationHint && !candidate.locationText.toLowerCase().includes(locationHint)) {
      continue;
    }

    if (sourceTime !== null) {
      const candidateTime = parseIsoDateMs(candidate.eventDate);
      if (candidateTime !== null) {
        const diffDays = Math.abs(sourceTime - candidateTime) / (1000 * 60 * 60 * 24);
        if (diffDays > maxDateSpreadDays) {
          continue;
        }
      }
    }

    const pairKey = buildCanonicalMatchKey(source.id, candidate.id);
    if (seenKeys.has(pairKey)) {
      continue;
    }
    seenKeys.add(pairKey);

    eligible.push(candidate);
    if (eligible.length >= maxResults) {
      break;
    }
  }

  return eligible;
}

function collectVisualTokens(report: ItemReport): {
  tokens: Set<string>;
  shape: string;
  material: string;
  hasData: boolean;
} {
  const ai = report.aiCharacteristics;
  const shape = cleanScalar(ai?.shape);
  const material = cleanScalar(ai?.material);
  const marks = ai?.distinctiveMarks ?? [];
  const accessories = ai?.accessories ?? [];
  const tags = [...report.tags, ...(ai?.tags ?? [])];

  const combined = [shape, material, ...marks, ...accessories, ...tags]
    .filter(Boolean)
    .join(' ');
  const tokens = tokenize(combined);

  return {
    tokens,
    shape,
    material,
    hasData: tokens.size > 0,
  };
}

function scoreVisualCharacteristics(
  source: ItemReport,
  candidate: ItemReport,
): MatchReason {
  const maxPoints = SCORING_WEIGHTS.visualCharacteristics;
  const visA = collectVisualTokens(source);
  const visB = collectVisualTokens(candidate);

  if (!visA.hasData || !visB.hasData) {
    return {
      attribute: 'visual_characteristics',
      label: 'Visual characteristics',
      points: Math.round(maxPoints * 0.4),
      maxPoints,
      status: 'unknown',
      explanation:
        'Visual features or marks are unavailable on at least one report (neutral score).',
    };
  }

  const shared = intersection(visA.tokens, visB.tokens);
  const ratio = shared.length / Math.max(visA.tokens.size, visB.tokens.size);
  const scaled = Math.min(1, ratio * 1.8);
  let points = Math.round(maxPoints * scaled);

  if (
    visA.material &&
    visB.material &&
    visA.material !== visB.material &&
    !visA.material.includes(visB.material) &&
    !visB.material.includes(visA.material)
  ) {
    points = Math.max(0, points - Math.round(maxPoints * 0.25));
  }

  const status: ReasonStatus =
    points >= maxPoints * 0.6 ? 'matched' : points > 0 ? 'partial' : 'mismatch';

  return {
    attribute: 'visual_characteristics',
    label: 'Visual characteristics',
    points,
    maxPoints,
    status,
    explanation:
      shared.length > 0
        ? `Shared visual clues (${shared.slice(0, 4).join(', ')}).`
        : 'Distinctive visual characteristics, shape, or material did not align.',
  };
}

function scoreDescriptionSimilarity(
  source: ItemReport,
  candidate: ItemReport,
): MatchReason {
  const maxPoints = SCORING_WEIGHTS.descriptionSimilarity;
  const tokensA = new Set([
    ...tokenize(source.title),
    ...tokenize(source.description),
    ...tokenize(source.aiCharacteristics?.summary ?? ''),
  ]);
  const tokensB = new Set([
    ...tokenize(candidate.title),
    ...tokenize(candidate.description),
    ...tokenize(candidate.aiCharacteristics?.summary ?? ''),
  ]);

  if (tokensA.size === 0 || tokensB.size === 0) {
    return {
      attribute: 'description_similarity',
      label: 'Description similarity',
      points: Math.round(maxPoints * 0.4),
      maxPoints,
      status: 'unknown',
      explanation: 'Insufficient description text on one report (neutral score).',
    };
  }

  const shared = intersection(tokensA, tokensB);
  const ratio = shared.length / Math.max(tokensA.size, tokensB.size);
  const scaled = Math.min(1, ratio * 2.2);
  const points = Math.round(maxPoints * scaled);
  const status: ReasonStatus =
    scaled >= 0.55 ? 'matched' : scaled > 0.15 ? 'partial' : 'mismatch';

  return {
    attribute: 'description_similarity',
    label: 'Description similarity',
    points,
    maxPoints,
    status,
    explanation:
      shared.length > 0
        ? `Matching description terms (${shared.slice(0, 4).join(', ')}).`
        : 'Descriptions share minimal wording overlap.',
  };
}

function scoreCategory(source: ItemReport, candidate: ItemReport): MatchReason {
  const maxPoints = SCORING_WEIGHTS.category;

  if (source.category === 'other' && candidate.category === 'other') {
    return {
      attribute: 'category',
      label: 'Category',
      points: Math.round(maxPoints * 0.45),
      maxPoints,
      status: 'partial',
      explanation:
        'Both reports use the broad "Other Items" category (limited specificity).',
    };
  }

  if (source.category === 'other' || candidate.category === 'other') {
    return {
      attribute: 'category',
      label: 'Category',
      points: Math.round(maxPoints * 0.35),
      maxPoints,
      status: 'unknown',
      explanation: 'One report uses the broad "Other Items" category (neutral).',
    };
  }

  if (source.category === candidate.category) {
    return {
      attribute: 'category',
      label: 'Category',
      points: maxPoints,
      maxPoints,
      status: 'matched',
      explanation: `Exact category match (${source.category}).`,
    };
  }

  return {
    attribute: 'category',
    label: 'Category',
    points: 0,
    maxPoints,
    status: 'mismatch',
    explanation: `Different categories (${source.category} vs ${candidate.category}).`,
  };
}

function scoreLocationProximity(source: ItemReport, candidate: ItemReport): MatchReason {
  const maxPoints = SCORING_WEIGHTS.locationProximity;
  const rawA = cleanScalar(source.locationText);
  const rawB = cleanScalar(candidate.locationText);

  if (!rawA || !rawB) {
    return {
      attribute: 'location_proximity',
      label: 'Location proximity',
      points: Math.round(maxPoints * 0.4),
      maxPoints,
      status: 'unknown',
      explanation: 'Location missing on at least one report (neutral score).',
    };
  }

  if (rawA === rawB || rawA.includes(rawB) || rawB.includes(rawA)) {
    return {
      attribute: 'location_proximity',
      label: 'Location proximity',
      points: maxPoints,
      maxPoints,
      status: 'matched',
      explanation: `Same or overlapping location ("${source.locationText}" / "${candidate.locationText}").`,
    };
  }

  const locA = tokenize(rawA);
  const locB = tokenize(rawB);
  const shared = intersection(locA, locB);
  const ratio = overlapRatio(locA, locB);
  const points = Math.round(maxPoints * Math.min(1, ratio * 1.6));

  return {
    attribute: 'location_proximity',
    label: 'Location proximity',
    points,
    maxPoints,
    status: ratio >= 0.45 ? 'matched' : ratio > 0 ? 'partial' : 'mismatch',
    explanation:
      shared.length > 0
        ? `Nearby area clue (${shared.join(', ')}).`
        : `Different locations ("${source.locationText}" vs "${candidate.locationText}").`,
  };
}

function scoreTimeProximity(source: ItemReport, candidate: ItemReport): MatchReason {
  const maxPoints = SCORING_WEIGHTS.timeProximity;
  const timeA = parseIsoDateMs(source.eventDate);
  const timeB = parseIsoDateMs(candidate.eventDate);

  if (timeA === null || timeB === null) {
    return {
      attribute: 'time_proximity',
      label: 'Time proximity',
      points: Math.round(maxPoints * 0.4),
      maxPoints,
      status: 'unknown',
      explanation: 'Date missing or invalid on one report (neutral score).',
    };
  }

  const diffDays = Math.abs(timeA - timeB) / (1000 * 60 * 60 * 24);
  if (diffDays <= SCORE_THRESHOLDS.dateWindowFullPointsDays) {
    return {
      attribute: 'time_proximity',
      label: 'Time proximity',
      points: maxPoints,
      maxPoints,
      status: 'matched',
      explanation: `Reported within ${String(Math.round(diffDays))} day(s).`,
    };
  }

  if (diffDays <= SCORE_THRESHOLDS.dateWindowModeratePointsDays) {
    return {
      attribute: 'time_proximity',
      label: 'Time proximity',
      points: Math.round(maxPoints * 0.7),
      maxPoints,
      status: 'partial',
      explanation: `Reported ${String(Math.round(diffDays))} days apart.`,
    };
  }

  if (diffDays <= SCORE_THRESHOLDS.dateWindowPartialPointsDays) {
    return {
      attribute: 'time_proximity',
      label: 'Time proximity',
      points: Math.round(maxPoints * 0.4),
      maxPoints,
      status: 'partial',
      explanation: `Reported ${String(Math.round(diffDays))} days apart.`,
    };
  }

  return {
    attribute: 'time_proximity',
    label: 'Time proximity',
    points: 0,
    maxPoints,
    status: 'mismatch',
    explanation: `Reported ${String(Math.round(diffDays))} days apart.`,
  };
}

function scoreColorAndBrand(source: ItemReport, candidate: ItemReport): MatchReason {
  const maxPoints = SCORING_WEIGHTS.colorAndBrand;
  const colorMax = Math.round(maxPoints * 0.5);
  const brandMax = maxPoints - colorMax;

  const colorsA = cleanTokens([
    ...source.colors,
    ...(source.aiCharacteristics?.colors ?? []),
  ]);
  const colorsB = cleanTokens([
    ...candidate.colors,
    ...(candidate.aiCharacteristics?.colors ?? []),
  ]);

  let colorPoints = 0;
  let colorStatus: ReasonStatus = 'unknown';
  let colorNote = 'colors unknown on one report';

  if (colorsA.size === 0 || colorsB.size === 0) {
    colorPoints = Math.round(colorMax * 0.4);
    colorStatus = 'unknown';
  } else {
    const sharedColors = intersection(colorsA, colorsB);
    if (sharedColors.length > 0) {
      const ratio = sharedColors.length / Math.max(colorsA.size, colorsB.size);
      colorPoints = Math.round(colorMax * ratio);
      colorStatus = ratio >= 0.6 ? 'matched' : 'partial';
      colorNote = `colors match (${sharedColors.join(', ')})`;
    } else {
      colorPoints = 0;
      colorStatus = 'mismatch';
      colorNote = `conflicting colors (${[...colorsA].join('/')} vs ${[...colorsB].join('/')})`;
    }
  }

  const brandA = cleanScalar(source.brand ?? source.aiCharacteristics?.brandOrText);
  const brandB = cleanScalar(candidate.brand ?? candidate.aiCharacteristics?.brandOrText);

  let brandPoints = 0;
  let brandStatus: ReasonStatus = 'unknown';
  let brandNote = 'brand unknown on one report';

  if (!brandA || !brandB) {
    brandPoints = Math.round(brandMax * 0.4);
    brandStatus = 'unknown';
  } else if (brandA === brandB || brandA.includes(brandB) || brandB.includes(brandA)) {
    brandPoints = brandMax;
    brandStatus = 'matched';
    brandNote = `brand matches (${source.brand ?? candidate.brand ?? brandA})`;
  } else {
    brandPoints = 0;
    brandStatus = 'mismatch';
    brandNote = `conflicting brands (${brandA} vs ${brandB})`;
  }

  const points = colorPoints + brandPoints;
  let status: ReasonStatus;
  if (colorStatus === 'mismatch' && brandStatus === 'mismatch') {
    status = 'mismatch';
  } else if (colorStatus === 'matched' && brandStatus === 'matched') {
    status = 'matched';
  } else if (colorStatus === 'unknown' && brandStatus === 'unknown') {
    status = 'unknown';
  } else if (colorStatus === 'mismatch' || brandStatus === 'mismatch') {
    status =
      colorPoints + brandPoints > Math.round(maxPoints * 0.4) ? 'partial' : 'mismatch';
  } else {
    status = 'partial';
  }

  return {
    attribute: 'color_and_brand',
    label: 'Colour & brand',
    points,
    maxPoints,
    status,
    explanation: `Color: ${colorNote}; Brand: ${brandNote}.`,
  };
}

function toStrengthLabel(score: number): MatchStrengthLabel {
  if (score >= SCORE_THRESHOLDS.strongPotentialMatchMin) {
    return 'Strong Potential Match';
  }
  if (score >= SCORE_THRESHOLDS.possibleMatchMin) {
    return 'Possible Match';
  }
  return 'Low Confidence';
}

/**
 * Stage 2: Explainable scoring for a single eligible candidate.
 */
export function scoreMatchCandidate(
  source: ItemReport,
  candidate: ItemReport,
): MatchCandidate {
  const reasons: MatchReason[] = [
    scoreVisualCharacteristics(source, candidate),
    scoreDescriptionSimilarity(source, candidate),
    scoreCategory(source, candidate),
    scoreLocationProximity(source, candidate),
    scoreTimeProximity(source, candidate),
    scoreColorAndBrand(source, candidate),
  ];

  let rawScore = reasons.reduce((sum, reason) => sum + reason.points, 0);

  // Broad-category safeguard: do not rank high solely because two items share a category
  // when specific item content (visual, description, colour/brand) has zero positive matches.
  const hasSpecificContentMatch = reasons
    .filter(
      (r) =>
        r.attribute === 'visual_characteristics' ||
        r.attribute === 'description_similarity' ||
        r.attribute === 'color_and_brand',
    )
    .some((r) => r.status === 'matched' || r.status === 'partial');

  if (!hasSpecificContentMatch) {
    rawScore = Math.min(rawScore, SCORE_THRESHOLDS.broadCategoryOnlyCap);
  }

  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  const matchingHighlights = reasons
    .filter((r) => r.status === 'matched' || r.status === 'partial')
    .map((r) => `${r.label}: ${r.explanation}`);

  const differencesAndUncertainty = reasons
    .filter((r) => r.status === 'mismatch' || r.status === 'unknown')
    .map((r) => `${r.label} (${r.status}): ${r.explanation}`);

  return {
    matchKey: buildCanonicalMatchKey(source.id, candidate.id),
    sourceReportId: source.id,
    candidateReport: candidate,
    score,
    confidenceLabel: toStrengthLabel(score),
    reasons,
    matchingHighlights,
    differencesAndUncertainty,
  };
}

/**
 * Full two-stage matching pipeline (Stage 1 filter -> Stage 2 explainable scoring).
 */
export function findRankedMatches(
  source: ItemReport,
  pool: readonly ItemReport[],
  options: CandidateFilterOptions = {},
): MatchCandidate[] {
  const stage1Candidates = filterMatchCandidates(source, pool, options);
  const scored: MatchCandidate[] = [];

  for (const candidate of stage1Candidates) {
    const match = scoreMatchCandidate(source, candidate);
    if (match.score >= SCORE_THRESHOLDS.minimumDisplayScore) {
      scored.push(match);
    }
  }

  return scored.sort((a, b) => b.score - a.score);
}
