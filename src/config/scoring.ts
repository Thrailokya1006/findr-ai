import type { ItemCategory, ScoringWeights } from '../types';

/**
 * Centralized deterministic heuristic ranking weights. Total sums to 100.
 * These are similarity ranking weights, not probabilities of ownership.
 * Unknown or omitted attributes receive neutral credit, never mismatch penalties.
 */
export const SCORING_WEIGHTS: ScoringWeights = {
  visualCharacteristics: 30,
  descriptionSimilarity: 20,
  category: 15,
  locationProximity: 15,
  timeProximity: 10,
  colorAndBrand: 10,
};

export const SCORE_THRESHOLDS = {
  strongPotentialMatchMin: 70,
  possibleMatchMin: 45,
  minimumDisplayScore: 20,
  broadCategoryOnlyCap: 32,
  dateWindowFullPointsDays: 2,
  dateWindowModeratePointsDays: 7,
  dateWindowPartialPointsDays: 21,
  stage1MaxDateSpreadDays: 90,
} as const;

export const UPLOAD_CONSTRAINTS = {
  maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB input upload ceiling
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  maxCompressedDimensionPx: 1280,
  compressedQuality: 0.82,
  // Spark-plan Cloud Firestore image budget (keeps docs well under 1 MiB limit)
  firestoreImageMaxDimensionPx: 720,
  firestoreImageTargetBytes: 240 * 1024,
  firestoreImageMaxDataUrlLength: 400_000,
} as const;

export const QUERY_LIMITS = {
  defaultReportPageSize: 20,
  maxCandidatePoolSize: 50,
  searchDebounceMs: 300,
} as const;

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  electronics: 'Electronics',
  wallet_id: 'Wallet & ID',
  keys: 'Keys & Access Cards',
  bag_luggage: 'Bags & Luggage',
  jewelry_watch: 'Jewelry & Watches',
  clothing_accessories: 'Clothing & Accessories',
  documents: 'Documents & Books',
  pets: 'Pets & Collars',
  other: 'Other Items',
};
