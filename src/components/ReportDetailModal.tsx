import { useEffect, useRef } from 'react';
import { Calendar, ImageOff, MapPin, ShieldCheck, Tag, X } from 'lucide-react';
import { ITEM_CATEGORY_LABELS } from '../config/scoring';
import type { ItemReport } from '../types';

interface ReportDetailModalProps {
  report: ItemReport | null;
  onClose: () => void;
  onInitiateClaim?: (foundReportId: string) => void;
  onOpenMatchCenter?: (reportId: string) => void;
}

export function ReportDetailModal({
  report,
  onClose,
  onInitiateClaim,
  onOpenMatchCenter,
}: ReportDetailModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!report) {
      return;
    }

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [report, onClose]);

  if (!report) {
    return null;
  }

  const isFound = report.type === 'found';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-detail-title"
        onClick={(event) => {
          event.stopPropagation();
        }}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#0d1424] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  isFound
                    ? 'rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-emerald-300'
                    : 'rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-rose-200'
                }
              >
                {report.type}
              </span>
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
                {ITEM_CATEGORY_LABELS[report.category]}
              </span>
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] capitalize text-slate-300">
                Status: {report.status.replace('_', ' ')}
              </span>
            </div>
            <h2
              id="report-detail-title"
              className="mt-2 text-xl font-semibold text-white"
            >
              {report.title}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close full report details"
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          {report.imageUrl ? (
            <img
              src={report.imageUrl}
              alt={`${report.type} item: ${report.title}`}
              className="max-h-72 w-full object-contain"
            />
          ) : (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-slate-500">
              <ImageOff className="h-8 w-8" aria-hidden="true" />
              <span className="text-xs">No image uploaded with this report</span>
            </div>
          )}
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-200">
          {report.description}
        </p>

        <dl className="mt-4 grid gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs sm:grid-cols-2">
          <div className="flex items-center gap-2 text-slate-300">
            <MapPin className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <dt className="sr-only">Location</dt>
            <dd>{report.locationText}</dd>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <Calendar className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <dt className="sr-only">Date</dt>
            <dd>{report.eventDate}</dd>
          </div>
          {report.brand ? (
            <div className="flex items-center gap-2 text-slate-300">
              <Tag className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <dt className="sr-only">Brand</dt>
              <dd>Brand: {report.brand}</dd>
            </div>
          ) : null}
          <div className="text-slate-400">
            Reported by{' '}
            <span className="text-slate-200">{report.reporterDisplayName}</span>
          </div>
        </dl>

        {report.aiCharacteristics ? (
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
            <p className="font-semibold text-emerald-300">Saved Visual Clues</p>
            <p className="mt-1 text-slate-300">{report.aiCharacteristics.summary}</p>
            {report.aiCharacteristics.distinctiveMarks.length > 0 ? (
              <p className="mt-1 text-slate-400">
                Marks: {report.aiCharacteristics.distinctiveMarks.join(', ')}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-800 pt-4">
          {onOpenMatchCenter ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMatchCenter(report.id);
              }}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              Inspect in Match Center
            </button>
          ) : null}

          {isFound && onInitiateClaim ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onInitiateClaim(report.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Initiate Ownership Claim</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
