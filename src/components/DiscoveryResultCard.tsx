import { ArrowRight, Calendar, Eye, ImageOff, MapPin, ShieldCheck } from 'lucide-react';
import { ITEM_CATEGORY_LABELS } from '../config/scoring';
import type { ItemReport, MatchCandidate } from '../types';

interface DiscoveryResultCardProps {
  match: MatchCandidate;
  onViewDetails: (report: ItemReport) => void;
  onInspectInMatchCenter: (reportId: string) => void;
  onStartClaim: (reportId: string) => void;
}

export function DiscoveryResultCard({
  match,
  onViewDetails,
  onInspectInMatchCenter,
  onStartClaim,
}: DiscoveryResultCardProps) {
  const { candidateReport } = match;

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1424]">
      <div className="relative aspect-[16/9] w-full bg-slate-950">
        {candidateReport.imageUrl ? (
          <img
            src={candidateReport.imageUrl}
            alt={`${candidateReport.type} item: ${candidateReport.title}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-500">
            <ImageOff className="h-5 w-5" aria-hidden="true" />
            <span>No image attached</span>
          </div>
        )}
        <span className="absolute top-3 left-3 rounded-full border border-emerald-500/40 bg-slate-950/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
          Score {match.score}/100 &middot; {match.confidenceLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-white">{candidateReport.title}</h3>
          <span className="shrink-0 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
            {ITEM_CATEGORY_LABELS[candidateReport.category]}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            {candidateReport.locationText}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            {candidateReport.eventDate}
          </span>
        </div>

        <p className="mt-2 text-xs text-slate-300">{candidateReport.description}</p>

        <div className="mt-3 grid gap-2 text-[11px]">
          {match.matchingHighlights.length > 0 ? (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2.5 text-emerald-200">
              <p className="font-semibold text-emerald-300">Matching</p>
              <ul className="mt-1 space-y-0.5">
                {match.matchingHighlights.slice(0, 3).map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {match.differencesAndUncertainty.length > 0 ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-400">
              <p className="font-semibold text-slate-300">Differences / Uncertainty</p>
              <ul className="mt-1 space-y-0.5">
                {match.differencesAndUncertainty.slice(0, 2).map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
          <button
            type="button"
            onClick={() => {
              onViewDetails(candidateReport);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View Full Report</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onInspectInMatchCenter(candidateReport.id);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <span>Match Center</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {candidateReport.type === 'found' ? (
            <button
              type="button"
              onClick={() => {
                onStartClaim(candidateReport.id);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verify &amp; Claim</span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
