import { isFirebaseConfigured } from '../config/firebase';
import { QUERY_LIMITS } from '../config/scoring';
import { findRankedMatches, type CandidateFilterOptions } from '../lib/matchingEngine';
import type { ItemReport, MatchCandidate, ReportType, SearchFilters } from '../types';
import type { ParsedSearchIntent } from '../utils/aiValidation';
import { filterReports } from '../utils/validation';
import { fetchReports } from './reportService';

/**
 * Runs Stage 1 bounded retrieval (Firestore opposite-type query when configured,
 * or provided pool in Demo Mode) followed by Stage 2 deterministic scoring.
 */
export async function searchMatchesForReport(
  sourceReport: ItemReport,
  localPool: readonly ItemReport[] = [],
  options: CandidateFilterOptions = {},
): Promise<MatchCandidate[]> {
  const oppositeType: ReportType = sourceReport.type === 'lost' ? 'found' : 'lost';

  let candidatePool: readonly ItemReport[] = localPool;

  if (isFirebaseConfigured()) {
    const remotePool = await fetchReports({
      type: oppositeType,
      pageSize: options.limit ?? QUERY_LIMITS.maxCandidatePoolSize,
    });
    candidatePool = remotePool;
  }

  return findRankedMatches(sourceReport, candidatePool, options);
}

export function rankDiscoveryMatches(input: {
  intent: ParsedSearchIntent;
  rawQuery: string;
  targetType: ReportType;
  manualFilters: SearchFilters;
  candidatePool: readonly ItemReport[];
}): MatchCandidate[] {
  const sourceType: ReportType = input.targetType === 'found' ? 'lost' : 'found';
  const effectiveCategory =
    input.manualFilters.category !== 'all'
      ? input.manualFilters.category
      : input.intent.characteristics.likelyCategory === 'unknown'
        ? 'other'
        : input.intent.characteristics.likelyCategory;

  const effectiveLocation =
    input.manualFilters.location.trim() || input.intent.inferredLocation || '';
  const effectiveDate =
    input.manualFilters.dateFrom ||
    input.manualFilters.dateTo ||
    input.intent.inferredDate ||
    new Date().toISOString().slice(0, 10);

  const syntheticQueryReport: ItemReport = {
    id: '__discovery_query__',
    type: sourceType,
    status: 'open',
    title: input.intent.characteristics.summary.slice(0, 80),
    description: input.rawQuery.trim() || input.intent.characteristics.summary,
    category: effectiveCategory,
    locationText: effectiveLocation,
    eventDate: effectiveDate,
    colors: input.intent.characteristics.colors,
    brand: input.intent.characteristics.brandOrText,
    tags: Array.from(
      new Set([...input.intent.characteristics.tags, ...input.intent.keywords]),
    ),
    imageUrl: null,
    imageStoragePath: null,
    imageHash: null,
    aiCharacteristics: input.intent.characteristics,
    reporterId: '__discovery_user__',
    reporterDisplayName: 'Query',
    hasVerificationQuestions: false,
    verificationPrompts: [],
    activeClaimId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Apply explicit manual filters deterministically (without querying Firestore)
  const filteredPool = filterReports(input.candidatePool, {
    ...input.manualFilters,
    type: input.targetType,
  });

  return findRankedMatches(syntheticQueryReport, filteredPool, {
    limit: QUERY_LIMITS.maxCandidatePoolSize,
  });
}
