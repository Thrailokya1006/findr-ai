import type { ItemReport } from './item';

export type ReasonStatus = 'matched' | 'partial' | 'unknown' | 'mismatch';

export type MatchAttribute =
  | 'visual_characteristics'
  | 'description_similarity'
  | 'category'
  | 'location_proximity'
  | 'time_proximity'
  | 'color_and_brand';

export interface MatchReason {
  attribute: MatchAttribute;
  label: string;
  points: number;
  maxPoints: number;
  status: ReasonStatus;
  explanation: string;
}

export type MatchStrengthLabel =
  'Strong Potential Match' | 'Possible Match' | 'Low Confidence';

/**
 * Deterministic similarity candidate between a source report and an opposite-type report.
 * `score` (0–100) reflects transparent attribute overlap, never probability of ownership.
 */
export interface MatchCandidate {
  matchKey: string;
  sourceReportId: string;
  candidateReport: ItemReport;
  score: number;
  confidenceLabel: MatchStrengthLabel;
  reasons: MatchReason[];
  matchingHighlights: string[];
  differencesAndUncertainty: string[];
}

export interface ScoringWeights {
  visualCharacteristics: number;
  descriptionSimilarity: number;
  category: number;
  locationProximity: number;
  timeProximity: number;
  colorAndBrand: number;
}
