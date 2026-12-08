import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitCompare,
  HelpCircle,
  Loader2,
  MinusCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { ITEM_CATEGORY_LABELS } from '../config/scoring';
import { useMatches } from '../hooks/useMatches';
import type { CandidateFilterOptions } from '../lib/matchingEngine';
import type { ItemReport, MatchStrengthLabel, ReasonStatus } from '../types';

interface MatchCenterPageProps {
  reports: ItemReport[];
  selectedReportId: string | null;
  onSelectReport: (reportId: string) => void;
  onInitiateClaim: (foundReportId: string) => void;
}

function ReasonIcon({ status }: { status: ReasonStatus }) {
  switch (status) {
    case 'matched':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />;
    case 'partial':
      return <GitCompare className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />;
    case 'unknown':
      return <HelpCircle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
    case 'mismatch':
      return <MinusCircle className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />;
  }
}

function strengthBadgeClasses(label: MatchStrengthLabel): string {
  switch (label) {
    case 'Strong Potential Match':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'Possible Match':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
    case 'Low Confidence':
      return 'border-slate-600 bg-slate-800 text-slate-300';
  }
}

export function MatchCenterPage({
  reports,
  selectedReportId,
  onSelectReport,
  onInitiateClaim,
}: MatchCenterPageProps) {
  const [requireSameCategory, setRequireSameCategory] = useState<boolean>(false);
  const [locationHint, setLocationHint] = useState<string>('');
  const [expandedCandidateId, setExpandedCandidateId] = useState<string | null>(null);

  const activeReports = useMemo(
    () => reports.filter((r) => r.status !== 'returned' && r.status !== 'archived'),
    [reports],
  );

  const selectedReport = useMemo(() => {
    if (activeReports.length === 0) {
      return null;
    }
    return (
      activeReports.find((r) => r.id === selectedReportId) ?? activeReports[0] ?? null
    );
  }, [activeReports, selectedReportId]);

  const stage1Options = useMemo<CandidateFilterOptions>(
    () => ({
      requireSameCategory,
      locationHint: locationHint.trim() || undefined,
    }),
    [requireSameCategory, locationHint],
  );

  const {
    matches: candidates,
    loading,
    error,
    refresh,
  } = useMatches(selectedReport, activeReports, stage1Options);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
          Two-Stage Intelligent Match Center
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
          Ranked Opposite-Type Matches
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-300">
          Stage 1 filters active opposite-type reports within bounded limits. Stage 2
          computes an explainable similarity ranking—never a probability or proof of
          ownership.
        </p>

        {activeReports.length > 0 && selectedReport ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-1">
              <label
                htmlFor="match-source-select"
                className="block text-xs font-medium text-slate-200"
              >
                Inspect matches for case
              </label>
              <select
                id="match-source-select"
                value={selectedReport.id}
                onChange={(event) => {
                  onSelectReport(event.target.value);
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              >
                {activeReports.map((report) => (
                  <option key={report.id} value={report.id}>
                    [{report.type.toUpperCase()}] {report.title} — {report.locationText}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="match-location-filter"
                className="block text-xs font-medium text-slate-200"
              >
                Stage 1 location filter (optional)
              </label>
              <input
                id="match-location-filter"
                type="text"
                value={locationHint}
                onChange={(event) => {
                  setLocationHint(event.target.value);
                }}
                placeholder="e.g. Library, North Gate"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-end justify-between gap-2 pb-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={requireSameCategory}
                  onChange={(event) => {
                    setRequireSameCategory(event.target.checked);
                  }}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500"
                />
                <span>Same category only</span>
              </label>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  void refresh();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void refresh();
            }}
            className="rounded-lg border border-rose-400/40 px-2.5 py-1 font-semibold hover:bg-rose-900/50"
          >
            Retry
          </button>
        </div>
      ) : null}

      {loading ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-[#0d1424] py-12 text-sm text-slate-300"
        >
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" aria-hidden="true" />
          <span>Searching opposite-type candidates...</span>
        </div>
      ) : !selectedReport ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0d1424] p-10 text-center text-sm text-slate-400">
          No open Lost or Found reports are available to match yet.
        </div>
      ) : candidates.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0d1424] p-10 text-center">
          <h2 className="text-base font-semibold text-white">
            No opposite-type matches met the threshold yet
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Selected case “{selectedReport.title}” ({selectedReport.type}) currently has
            no {selectedReport.type === 'lost' ? 'found' : 'lost'} reports with sufficient
            attribute overlap.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-2.5 text-xs text-slate-300">
            <span>
              Showing {candidates.length} opposite-type match(es) for{' '}
              <strong className="text-white">{selectedReport.title}</strong>
            </span>
            <span className="text-amber-200/90">
              Similarity ranking only — never proof or probability of ownership.
            </span>
          </div>

          <div className="grid gap-4">
            {candidates.map((match) => {
              const foundTarget =
                match.candidateReport.type === 'found'
                  ? match.candidateReport
                  : selectedReport.type === 'found'
                    ? selectedReport
                    : null;
              const isExpanded = expandedCandidateId === match.candidateReport.id;

              return (
                <article
                  key={match.matchKey}
                  className="rounded-2xl border border-slate-800 bg-[#0d1424] p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${strengthBadgeClasses(match.confidenceLabel)}`}
                        >
                          Score {match.score}/100 &middot; {match.confidenceLabel}
                        </span>
                        <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] uppercase text-slate-300">
                          {match.candidateReport.type} &middot;{' '}
                          {ITEM_CATEGORY_LABELS[match.candidateReport.category]}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold text-white">
                        {match.candidateReport.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">
                        {match.candidateReport.locationText} &middot;{' '}
                        {match.candidateReport.eventDate} &middot; Reported by{' '}
                        {match.candidateReport.reporterDisplayName}
                      </p>
                      <p className="mt-2 text-sm text-slate-300">
                        {match.candidateReport.description}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => {
                          setExpandedCandidateId(
                            isExpanded ? null : match.candidateReport.id,
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                      >
                        <span>{isExpanded ? 'Hide Details' : 'View Candidate'}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>

                      {foundTarget ? (
                        <button
                          type="button"
                          onClick={() => {
                            onInitiateClaim(foundTarget.id);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                        >
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Initiate Claim</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 border-t border-slate-800/80 pt-4 md:grid-cols-2">
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                      <h3 className="text-xs font-semibold text-emerald-300">
                        Matching Characteristics
                      </h3>
                      {match.matchingHighlights.length === 0 ? (
                        <p className="mt-1 text-[11px] text-slate-400">
                          No strong positive attribute matches.
                        </p>
                      ) : (
                        <ul className="mt-1.5 space-y-1 text-[11px] text-slate-200">
                          {match.matchingHighlights.map((item) => (
                            <li key={item}>• {item}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <h3 className="text-xs font-semibold text-slate-200">
                        Differences &amp; Uncertainty
                      </h3>
                      {match.differencesAndUncertainty.length === 0 ? (
                        <p className="mt-1 text-[11px] text-slate-400">
                          No differences or missing attributes flagged.
                        </p>
                      ) : (
                        <ul className="mt-1.5 space-y-1 text-[11px] text-slate-400">
                          {match.differencesAndUncertainty.map((item) => (
                            <li key={item}>• {item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="mt-4 space-y-3 border-t border-slate-800/80 pt-4">
                      {match.candidateReport.imageUrl ? (
                        <img
                          src={match.candidateReport.imageUrl}
                          alt={`Candidate item: ${match.candidateReport.title}`}
                          className="max-h-48 rounded-xl border border-slate-800 object-cover"
                        />
                      ) : null}
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {match.reasons.map((reason) => (
                          <div
                            key={reason.attribute}
                            className="flex items-start gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5 text-xs"
                          >
                            <div className="mt-0.5 shrink-0">
                              <ReasonIcon status={reason.status} />
                            </div>
                            <div>
                              <p className="font-medium text-slate-200">
                                {reason.label}: {reason.points}/{reason.maxPoints} pts (
                                <span className="capitalize">{reason.status}</span>)
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {reason.explanation}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
