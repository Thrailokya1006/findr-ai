import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  Eye,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { AiCharacteristicsReview } from '../components/AiCharacteristicsReview';
import { DiscoveryResultCard } from '../components/DiscoveryResultCard';
import { ReportDetailModal } from '../components/ReportDetailModal';
import {
  ITEM_CATEGORY_LABELS,
  QUERY_LIMITS,
  UPLOAD_CONSTRAINTS,
} from '../config/scoring';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { parseLocalSearchIntent } from '../lib/localDiscovery';
import {
  GeminiServiceError,
  parseDiscoveryQueryWithGemini,
  type AnalyzeItemInput,
  type DiscoverySearchIntentResult,
} from '../services/geminiService';
import { rankDiscoveryMatches } from '../services/matchingService';
import type {
  ExtractedCharacteristics,
  ItemCategory,
  ItemReport,
  ReportType,
  SearchFilters,
} from '../types';
import type { ParsedSearchIntent } from '../utils/aiValidation';
import { filterReports, VALID_CATEGORIES, validateImageFile } from '../utils/validation';

interface DiscoveryPageProps {
  reports: ItemReport[];
  isDemoMode: boolean;
  onInspectInMatchCenter: (reportId: string) => void;
  onStartClaim: (reportId: string) => void;
  onParseSearchQuery?: (input: AnalyzeItemInput) => Promise<DiscoverySearchIntentResult>;
}

const DEFAULT_MANUAL_FILTERS: SearchFilters = {
  query: '',
  type: 'found',
  category: 'all',
  location: '',
  dateFrom: '',
  dateTo: '',
  includeReturned: false,
};

export function DiscoveryPage({
  reports,
  isDemoMode,
  onInspectInMatchCenter,
  onStartClaim,
  onParseSearchQuery = parseDiscoveryQueryWithGemini,
}: DiscoveryPageProps) {
  const [queryText, setQueryText] = useState<string>('');
  const [targetType, setTargetType] = useState<ReportType>('found');
  const [manualFilters, setManualFilters] =
    useState<SearchFilters>(DEFAULT_MANUAL_FILTERS);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState<boolean>(false);
  const [usedFallback, setUsedFallback] = useState<boolean>(false);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [fromCache, setFromCache] = useState<boolean>(false);
  const [parsedIntent, setParsedIntent] = useState<ParsedSearchIntent | null>(null);
  const [detailReport, setDetailReport] = useState<ItemReport | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const debouncedManualQuery = useDebouncedValue(
    manualFilters.query,
    QUERY_LIMITS.searchDebounceMs,
  );
  const debouncedManualLocation = useDebouncedValue(
    manualFilters.location,
    QUERY_LIMITS.searchDebounceMs,
  );

  const effectiveManualFilters = useMemo<SearchFilters>(
    () => ({
      ...manualFilters,
      type: targetType,
      query: debouncedManualQuery,
      location: debouncedManualLocation,
    }),
    [manualFilters, targetType, debouncedManualQuery, debouncedManualLocation],
  );

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (file: File | null) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    if (!file) {
      setImageFile(null);
      return;
    }

    const fileError = validateImageFile(file);
    if (fileError) {
      setImageFile(null);
      setError(fileError);
      return;
    }

    setError(null);
    setNotConfigured(false);
    setImageFile(file);
    if (typeof URL.createObjectURL === 'function') {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const applyIntentResult = (
    intent: ParsedSearchIntent,
    isFallback: boolean,
    cached: boolean,
  ) => {
    setParsedIntent(intent);
    setUsedFallback(isFallback);
    setFromCache(cached);
    if (intent.inferredTargetType) {
      setTargetType(intent.inferredTargetType);
    }
  };

  const runFallbackHeuristic = () => {
    const intent = parseLocalSearchIntent(queryText, imageFile);
    applyIntentResult(intent, true, false);
    setError(null);
  };

  const runAiDiscovery = async () => {
    const hasManualOnly =
      manualFilters.category !== 'all' ||
      manualFilters.location.trim().length > 0 ||
      manualFilters.dateFrom.length > 0 ||
      manualFilters.dateTo.length > 0 ||
      manualFilters.query.trim().length > 0;

    if (!queryText.trim() && !imageFile) {
      if (hasManualOnly) {
        setError(null);
        setParsedIntent(null);
        return;
      }
      setError(
        'Enter a natural-language description, upload an item photo, or set manual filters to search.',
      );
      return;
    }

    setError(null);
    setNotConfigured(false);

    if (isDemoMode) {
      runFallbackHeuristic();
      return;
    }

    setAnalyzing(true);
    try {
      const result = await onParseSearchQuery({
        imageFile,
        description: queryText,
      });
      applyIntentResult(result.intent, false, result.fromCache);
    } catch (err) {
      if (err instanceof GeminiServiceError && err.code === 'NOT_CONFIGURED') {
        setNotConfigured(true);
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to run Gemini discovery search. Please retry.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSearchSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runAiDiscovery();
  };

  const handleReviewedUpdate = (updated: ExtractedCharacteristics) => {
    setParsedIntent((prev) =>
      prev
        ? {
            ...prev,
            characteristics: updated,
          }
        : null,
    );
  };

  const rankedMatches = useMemo(() => {
    if (!parsedIntent) {
      return null;
    }
    return rankDiscoveryMatches({
      intent: parsedIntent,
      rawQuery: queryText,
      targetType,
      manualFilters: effectiveManualFilters,
      candidatePool: reports,
    });
  }, [parsedIntent, queryText, targetType, effectiveManualFilters, reports]);

  const manualFilteredReports = useMemo(() => {
    if (parsedIntent !== null) {
      return [];
    }
    const hasActiveManualFilter =
      effectiveManualFilters.category !== 'all' ||
      effectiveManualFilters.location.trim().length > 0 ||
      effectiveManualFilters.dateFrom.length > 0 ||
      effectiveManualFilters.dateTo.length > 0 ||
      effectiveManualFilters.query.trim().length > 0;
    if (!hasActiveManualFilter) {
      return [];
    }
    return filterReports(reports, effectiveManualFilters).slice(
      0,
      QUERY_LIMITS.maxCandidatePoolSize,
    );
  }, [parsedIntent, reports, effectiveManualFilters]);

  const maxMb = Math.round(UPLOAD_CONSTRAINTS.maxFileSizeBytes / (1024 * 1024));
  const totalResultsCount =
    rankedMatches !== null ? rankedMatches.length : manualFilteredReports.length;
  const showingResults = rankedMatches !== null || manualFilteredReports.length > 0;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Unified AI Discovery &amp; Search
          </p>
          <span
            className={
              isDemoMode || usedFallback
                ? 'rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-medium text-amber-200'
                : 'rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300'
            }
          >
            {isDemoMode
              ? 'Local Heuristic Fallback (Firebase AI Logic Not Configured)'
              : 'Powered by Gemini 2.5 Flash via Firebase AI Logic'}
          </span>
        </div>

        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
          Search by natural language, photo, or structured filters
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-300">
          Describe what happened (e.g. &ldquo;I lost a black backpack near the library
          yesterday&rdquo;), attach a photo, or refine with manual filters below. AI runs
          only when you submit—never on keystrokes.
        </p>

        <form
          onSubmit={handleSearchSubmit}
          className="mt-6 space-y-5 border-t border-slate-800/80 pt-5"
        >
          {error ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {notConfigured ? (
                  <button
                    type="button"
                    onClick={runFallbackHeuristic}
                    className="rounded-lg border border-amber-400/40 bg-amber-950/60 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-900/60"
                  >
                    Use Local Heuristic Fallback
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void runAiDiscovery();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-950/60 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-900/60"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-3 md:col-span-2">
              <div>
                <label
                  htmlFor="discovery-query"
                  className="block text-xs font-medium text-slate-200"
                >
                  Natural-language search query
                </label>
                <textarea
                  id="discovery-query"
                  rows={3}
                  value={queryText}
                  onChange={(event) => {
                    setQueryText(event.target.value);
                  }}
                  placeholder="e.g. I lost a black backpack near the library yesterday."
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="discovery-target-type"
                  className="block text-xs font-medium text-slate-200"
                >
                  Search target
                </label>
                <select
                  id="discovery-target-type"
                  value={targetType}
                  onChange={(event) => {
                    setTargetType(event.target.value as ReportType);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white sm:w-72"
                >
                  <option value="found">Found reports (looking for my lost item)</option>
                  <option value="lost">Lost reports (matching an item I found)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-dashed border-slate-700 bg-slate-950/70 p-4">
              <div>
                <p className="text-xs font-medium text-slate-200">
                  Item photo search (optional, max {maxMb} MB)
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  JPEG, PNG, or WebP. Cached by SHA-256 hash.
                </p>
              </div>

              {previewUrl ? (
                <div className="relative mt-3 overflow-hidden rounded-lg border border-slate-700">
                  <img
                    src={previewUrl}
                    alt="Uploaded discovery query preview"
                    className="h-28 w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Remove discovery image"
                    onClick={() => {
                      handleFileChange(null);
                      if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                      }
                    }}
                    className="absolute top-1.5 right-1.5 rounded-full bg-slate-950/90 p-1 text-slate-200 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="my-3 flex flex-col items-center justify-center text-slate-500">
                  <ImageIcon className="h-7 w-7" aria-hidden="true" />
                  <span className="mt-1 text-[11px]">No image selected</span>
                </div>
              )}

              <label
                htmlFor="discovery-photo-upload"
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>{imageFile ? 'Replace Photo' : 'Upload Photo'}</span>
                <input
                  ref={fileInputRef}
                  id="discovery-photo-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    handleFileChange(event.target.files?.[0] ?? null);
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <fieldset className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
            <legend className="px-1 text-xs font-semibold text-slate-300">
              Manual Filters (debounced, zero extra AI or Firestore calls)
            </legend>

            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label
                  htmlFor="discovery-filter-keyword"
                  className="block text-[11px] font-medium text-slate-300"
                >
                  Keywords
                </label>
                <div className="relative mt-1">
                  <Search
                    className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    id="discovery-filter-keyword"
                    type="search"
                    value={manualFilters.query}
                    onChange={(event) => {
                      setManualFilters({
                        ...manualFilters,
                        query: event.target.value,
                      });
                    }}
                    placeholder="Keyword..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pr-2.5 pl-8 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="discovery-filter-category"
                  className="block text-[11px] font-medium text-slate-300"
                >
                  Category
                </label>
                <select
                  id="discovery-filter-category"
                  value={manualFilters.category}
                  onChange={(event) => {
                    setManualFilters({
                      ...manualFilters,
                      category: event.target.value as ItemCategory | 'all',
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="all">All categories</option>
                  {VALID_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {ITEM_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="discovery-filter-location"
                  className="block text-[11px] font-medium text-slate-300"
                >
                  Location
                </label>
                <input
                  id="discovery-filter-location"
                  type="text"
                  value={manualFilters.location}
                  onChange={(event) => {
                    setManualFilters({
                      ...manualFilters,
                      location: event.target.value,
                    });
                  }}
                  placeholder="e.g. Library"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="discovery-filter-date-from"
                  className="block text-[11px] font-medium text-slate-300"
                >
                  Date from
                </label>
                <input
                  id="discovery-filter-date-from"
                  type="date"
                  value={manualFilters.dateFrom}
                  onChange={(event) => {
                    setManualFilters({
                      ...manualFilters,
                      dateFrom: event.target.value,
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="discovery-filter-date-to"
                  className="block text-[11px] font-medium text-slate-300"
                >
                  Date to
                </label>
                <input
                  id="discovery-filter-date-to"
                  type="date"
                  value={manualFilters.dateTo}
                  onChange={(event) => {
                    setManualFilters({
                      ...manualFilters,
                      dateTo: event.target.value,
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                setManualFilters(DEFAULT_MANUAL_FILTERS);
                setParsedIntent(null);
                setError(null);
                handleFileChange(null);
                if (fileInputRef.current) {
                  fileInputRef.current.value = '';
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Search</span>
            </button>

            <button
              type="submit"
              disabled={analyzing}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Searching with AI...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Extract Clues &amp; Find Matches</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      <div role="status" aria-live="polite" className="sr-only">
        {analyzing
          ? 'Searching and extracting item attributes.'
          : showingResults
            ? `Found ${String(totalResultsCount)} matching report(s).`
            : ''}
      </div>

      {parsedIntent ? (
        <section aria-labelledby="extracted-clues-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="extracted-clues-heading" className="text-sm font-semibold text-white">
              Extracted Search Attributes{' '}
              {usedFallback || isDemoMode
                ? '(Local Heuristic Fallback)'
                : '(Gemini via Firebase AI Logic)'}
            </h2>
            <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
              {parsedIntent.inferredLocation ? (
                <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5">
                  Location clue: {parsedIntent.inferredLocation}
                </span>
              ) : null}
              {parsedIntent.inferredDate ? (
                <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5">
                  Date clue: {parsedIntent.inferredDate}
                </span>
              ) : null}
            </div>
          </div>
          <AiCharacteristicsReview
            characteristics={parsedIntent.characteristics}
            fromCache={fromCache}
            onChange={handleReviewedUpdate}
          />
        </section>
      ) : null}

      {rankedMatches !== null ? (
        <section aria-labelledby="discovery-results-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="discovery-results-heading"
              className="text-sm font-semibold text-white"
            >
              Ranked Potential Matches ({rankedMatches.length})
            </h2>
            <p className="text-xs text-slate-400">
              Similarity ranking only — never proof or probability of ownership.
            </p>
          </div>

          {rankedMatches.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0d1424] p-8 text-center text-xs text-slate-400">
              No eligible {targetType} reports matched your search and filters. Try
              widening manual filters or adjusting the extracted attributes above.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {rankedMatches.map((match) => (
                <DiscoveryResultCard
                  key={match.matchKey}
                  match={match}
                  onViewDetails={setDetailReport}
                  onInspectInMatchCenter={onInspectInMatchCenter}
                  onStartClaim={onStartClaim}
                />
              ))}
            </div>
          )}
        </section>
      ) : manualFilteredReports.length > 0 ? (
        <section aria-labelledby="manual-results-heading" className="space-y-3">
          <h2 id="manual-results-heading" className="text-sm font-semibold text-white">
            Manual Filter Results ({manualFilteredReports.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {manualFilteredReports.map((report) => (
              <article
                key={report.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0d1424] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-white">{report.title}</h3>
                    <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
                      {ITEM_CATEGORY_LABELS[report.category]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {report.locationText} &middot; {report.eventDate}
                  </p>
                  <p className="mt-2 text-xs text-slate-300">{report.description}</p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800/80 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailReport(report);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View Full Report</span>
                  </button>
                  {report.type === 'found' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onStartClaim(report.id);
                      }}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      Verify &amp; Claim
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <ReportDetailModal
        report={detailReport}
        onClose={() => {
          setDetailReport(null);
        }}
        onOpenMatchCenter={onInspectInMatchCenter}
        onInitiateClaim={onStartClaim}
      />
    </div>
  );
}
