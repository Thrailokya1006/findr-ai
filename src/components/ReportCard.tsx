import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, ImageOff, MapPin, Tag } from 'lucide-react';
import { ITEM_CATEGORY_LABELS } from '../config/scoring';
import type { ItemReport, ItemStatus } from '../types';

interface ReportCardProps {
  report: ItemReport;
  showOwnerActions?: boolean;
  updatingStatus?: boolean;
  onStatusChange?: (report: ItemReport, nextStatus: ItemStatus) => void;
}

const STATUS_LABELS: Record<ItemStatus, string> = {
  open: 'Open Case',
  claim_pending: 'Claim Pending',
  returned: 'Returned',
  archived: 'Archived',
};

export function ReportCard({
  report,
  showOwnerActions = false,
  updatingStatus = false,
  onStatusChange,
}: ReportCardProps) {
  const [confirmReturn, setConfirmReturn] = useState<boolean>(false);
  const isLost = report.type === 'lost';

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1424] transition-colors hover:border-slate-700">
      <div className="relative aspect-[16/10] w-full bg-slate-950">
        {report.imageUrl ? (
          <img
            src={report.imageUrl}
            alt={`${report.type} item photo: ${report.title}`}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-500">
            <ImageOff className="h-8 w-8" aria-hidden="true" />
            <span className="text-xs">No image attached</span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <span
            className={
              isLost
                ? 'rounded-full border border-rose-400/40 bg-rose-950/90 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-rose-200'
                : 'rounded-full border border-emerald-400/40 bg-emerald-950/90 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-200'
            }
          >
            {isLost ? 'Lost' : 'Found'}
          </span>

          <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
            {report.status === 'returned' ? (
              <CheckCircle2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            ) : (
              <Clock className="h-3 w-3 text-amber-400" aria-hidden="true" />
            )}
            <span>{STATUS_LABELS[report.status]}</span>
          </span>

          {report.id.startsWith('sample-') ? (
            <span className="rounded-full border border-amber-400/40 bg-amber-950/90 px-2 py-0.5 text-[10px] font-medium text-amber-200">
              Sample Data
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-white">{report.title}</h3>
          <span className="shrink-0 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300">
            {ITEM_CATEGORY_LABELS[report.category]}
          </span>
        </div>

        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-300">
          {report.description}
        </p>

        <dl className="mt-4 space-y-1.5 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <dt className="sr-only">Location</dt>
            <dd>{report.locationText}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <dt className="sr-only">Date</dt>
            <dd>{report.eventDate}</dd>
          </div>
          {report.brand ? (
            <div className="flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <dt className="sr-only">Brand</dt>
              <dd>Brand: {report.brand}</dd>
            </div>
          ) : null}
        </dl>

        {(report.colors.length > 0 || report.tags.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {report.colors.map((color) => (
              <span
                key={`color-${color}`}
                className="rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300"
              >
                {color}
              </span>
            ))}
            {report.tags.slice(0, 4).map((tag) => (
              <span
                key={`tag-${tag}`}
                className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto space-y-2 border-t border-slate-800/80 pt-3 text-[11px] text-slate-400">
          <div className="flex items-center justify-between gap-2">
            <span>Reported by {report.reporterDisplayName}</span>
            {showOwnerActions && onStatusChange ? (
              report.status === 'returned' ? (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => {
                    onStatusChange(report, 'archived');
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  Archive Returned
                </button>
              ) : report.status === 'archived' ? (
                <span className="text-[11px] text-slate-500">Archived</span>
              ) : confirmReturn ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => {
                      setConfirmReturn(false);
                      onStatusChange(report, 'returned');
                    }}
                    className="rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    Confirm Returned
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReturn(false);
                    }}
                    className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => {
                    setConfirmReturn(true);
                  }}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                >
                  Mark Returned
                </button>
              )
            ) : null}
          </div>
          {showOwnerActions ? (
            <p className="text-[10px] text-slate-500">
              Last updated: {new Date(report.updatedAt).toLocaleString()}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}
