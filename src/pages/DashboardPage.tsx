import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  PlusCircle,
  RefreshCw,
  SearchX,
  Sparkles,
} from 'lucide-react';
import { FilterBar } from '../components/FilterBar';
import { ReportCard } from '../components/ReportCard';
import { getMissingFirebaseEnvKeys } from '../config/firebase';
import { QUERY_LIMITS } from '../config/scoring';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { ItemReport, SearchFilters } from '../types';
import { filterReports } from '../utils/validation';

interface DashboardPageProps {
  reports: ItemReport[];
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  firebaseReady: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onReportLost: () => void;
  onReportFound: () => void;
  onOpenDiscovery?: () => void;
}

const DEFAULT_FILTERS: SearchFilters = {
  query: '',
  type: 'all',
  category: 'all',
  location: '',
  dateFrom: '',
  dateTo: '',
  includeReturned: false,
};

export function DashboardPage({
  reports,
  loading,
  error,
  hasMore,
  firebaseReady,
  onRefresh,
  onLoadMore,
  onReportLost,
  onReportFound,
  onOpenDiscovery,
}: DashboardPageProps) {
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const debouncedQuery = useDebouncedValue(filters.query, QUERY_LIMITS.searchDebounceMs);
  const debouncedLocation = useDebouncedValue(
    filters.location,
    QUERY_LIMITS.searchDebounceMs,
  );

  const effectiveFilters = useMemo<SearchFilters>(
    () => ({
      ...filters,
      query: debouncedQuery,
      location: debouncedLocation,
    }),
    [filters, debouncedQuery, debouncedLocation],
  );

  const filteredReports = useMemo(
    () => filterReports(reports, effectiveFilters),
    [reports, effectiveFilters],
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Case Discovery Board
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Find anything. Match intelligently. Verify securely.
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              Browse live Lost &amp; Found reports backed by Cloud Firestore and Gemini AI
              Logic, or file a new report to start discovery.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onReportLost}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Report Lost</span>
            </button>
            <button
              type="button"
              onClick={onReportFound}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <PlusCircle className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Report Found</span>
            </button>
            {onOpenDiscovery ? (
              <button
                type="button"
                onClick={onOpenDiscovery}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>AI Discovery</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {!firebaseReady ? (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-amber-200"
        >
          <p className="font-semibold text-white">
            Sample / Demo Mode — Firebase not connected yet
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-200/90">
            Displaying clearly labelled <strong>Sample Data</strong> so you can test
            filtering, matching, and verification flows locally. Add your Firebase
            credentials in <code>.env.local</code> (local) or Vercel{' '}
            <strong>Environment Variables</strong> (hosted, then redeploy without build
            cache) to switch to live Cloud Firestore and Gemini AI Logic.
          </p>
          <p className="mt-1.5 text-[11px] text-amber-300/90">
            Missing in this build:{' '}
            <code>{getMissingFirebaseEnvKeys().join(', ') || 'Unknown'}</code>
          </p>
        </div>
      ) : null}

      <FilterBar
        filters={filters}
        onChange={setFilters}
        onReset={() => {
          setFilters(DEFAULT_FILTERS);
        }}
      />

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-200">
          Active Cases ({filteredReports.length})
        </h2>
        <button
          type="button"
          disabled={!firebaseReady || loading}
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw
            className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-white">Could not load reports</p>
              <p className="mt-1 text-xs text-rose-200/90">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-900/60"
          >
            Retry
          </button>
        </div>
      ) : null}

      {loading && reports.length === 0 ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-800 bg-[#0d1424] py-14 text-sm text-slate-300"
        >
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" aria-hidden="true" />
          <span>Loading reports from Firestore...</span>
        </div>
      ) : null}

      {!loading && !error && filteredReports.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#0d1424] px-6 py-14 text-center">
          <SearchX className="h-10 w-10 text-slate-500" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-white">
            No matching reports found
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            {reports.length === 0
              ? 'No reports have been filed yet. Submit a Lost or Found report to populate the case board.'
              : 'Try broadening your keyword, location, category, or date range filters.'}
          </p>
        </div>
      ) : null}

      {filteredReports.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredReports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      ) : null}

      {hasMore ? (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onLoadMore}
            className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? 'Loading more...' : 'Load more reports'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
