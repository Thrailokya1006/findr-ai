import { useCallback, useEffect, useState } from 'react';
import { isFirebaseConfigured } from '../config/firebase';
import type { CandidateFilterOptions } from '../lib/matchingEngine';
import { searchMatchesForReport } from '../services/matchingService';
import type { ItemReport, MatchCandidate } from '../types';

export interface UseMatchesResult {
  matches: MatchCandidate[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useMatches(
  sourceReport: ItemReport | null,
  localPool: readonly ItemReport[],
  options: CandidateFilterOptions = {},
): UseMatchesResult {
  const { requireSameCategory, maxDateSpreadDays, locationHint, limit } = options;
  const firebaseReady = isFirebaseConfigured();
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    if (!sourceReport) {
      setMatches([]);
      setError(null);
      setLoading(false);
      return;
    }

    if (firebaseReady) {
      setLoading(true);
    }
    setError(null);

    try {
      const ranked = await searchMatchesForReport(sourceReport, localPool, {
        requireSameCategory,
        maxDateSpreadDays,
        locationHint,
        limit,
      });
      setMatches(ranked);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to search opposite-type reports.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [
    sourceReport,
    localPool,
    firebaseReady,
    requireSameCategory,
    maxDateSpreadDays,
    locationHint,
    limit,
  ]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  return {
    matches,
    loading,
    error,
    refresh: runSearch,
  };
}
