import { useCallback, useEffect, useState } from 'react';
import { isFirebaseConfigured } from '../config/firebase';
import { QUERY_LIMITS } from '../config/scoring';
import { fetchReports, fetchUserReports } from '../services/reportService';
import type { ItemReport } from '../types';

export interface UseReportsOptions {
  mode: 'public' | 'mine';
  userId?: string | null;
}

export interface UseReportsResult {
  reports: ItemReport[];
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  refresh: () => Promise<void>;
  loadMore: () => void;
}

export function useReports(options: UseReportsOptions): UseReportsResult {
  const { mode, userId } = options;
  const firebaseReady = isFirebaseConfigured();

  const [reports, setReports] = useState<ItemReport[]>([]);
  const [pageSize, setPageSize] = useState<number>(QUERY_LIMITS.defaultReportPageSize);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);

  const load = useCallback(
    async (requestedSize: number) => {
      if (!firebaseReady) {
        setReports([]);
        setError(null);
        setLoading(false);
        return;
      }

      if (mode === 'mine' && !userId) {
        setReports([]);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const fetched =
          mode === 'mine' && userId
            ? await fetchUserReports(userId, requestedSize)
            : await fetchReports({ pageSize: requestedSize });
        setReports(fetched);
        setHasMore(fetched.length >= requestedSize);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to load reports from Firestore.';
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [firebaseReady, mode, userId],
  );

  useEffect(() => {
    void load(pageSize);
  }, [load, pageSize]);

  const refresh = useCallback(async () => {
    await load(pageSize);
  }, [load, pageSize]);

  const loadMore = useCallback(() => {
    setPageSize((prev) => prev + QUERY_LIMITS.defaultReportPageSize);
  }, []);

  return {
    reports,
    loading,
    error,
    hasMore,
    refresh,
    loadMore,
  };
}
