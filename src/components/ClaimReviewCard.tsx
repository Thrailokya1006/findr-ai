import { useState } from 'react';
import {
  canTransitionClaimStatus,
  CLAIM_STATUS_LABELS,
} from '../lib/verificationWorkflow';
import type { ClaimRecord, ClaimStatus, ItemReport } from '../types';

interface ClaimReviewCardProps {
  claim: ClaimRecord;
  targetReport: ItemReport | undefined;
  currentUserId: string;
  onDecision: (
    claim: ClaimRecord,
    nextStatus: ClaimStatus,
    reviewerNote: string,
  ) => Promise<void>;
}

export function ClaimReviewCard({
  claim,
  targetReport,
  currentUserId,
  onDecision,
}: ClaimReviewCardProps) {
  const [reviewerNote, setReviewerNote] = useState<string>(claim.reviewerNote ?? '');
  const isFinder = claim.finderId === currentUserId;

  return (
    <article className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            {targetReport?.title ?? `Report ${claim.reportId}`}
          </h3>
          <p className="text-[11px] text-slate-400">
            Claimant: {claim.claimantDisplayName}
          </p>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
          {CLAIM_STATUS_LABELS[claim.status]}
        </span>
      </div>

      <dl className="mt-3 space-y-2 border-t border-slate-800/80 pt-3 text-xs">
        {claim.answers.map((ans) => (
          <div key={ans.questionId}>
            <dt className="text-slate-400">{ans.prompt}</dt>
            <dd className="font-medium text-slate-100">
              Submitted answer: {ans.answerText}
            </dd>
          </div>
        ))}
        {claim.claimantNote ? (
          <div>
            <dt className="text-slate-400">Claimant note</dt>
            <dd className="text-slate-200">{claim.claimantNote}</dd>
          </div>
        ) : null}
        {claim.followUpNote ? (
          <div>
            <dt className="text-amber-300">Follow-up response</dt>
            <dd className="text-slate-100">{claim.followUpNote}</dd>
          </div>
        ) : null}
      </dl>

      {isFinder ? (
        <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-3">
          <label
            htmlFor={`review-note-${claim.id}`}
            className="block text-[11px] text-slate-400"
          >
            Reviewer decision note (do not paste expected answers)
          </label>
          <input
            id={`review-note-${claim.id}`}
            type="text"
            value={reviewerNote}
            onChange={(event) => {
              setReviewerNote(event.target.value);
            }}
            placeholder="Optional handoff or clarification request"
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={
                !canTransitionClaimStatus(
                  claim.status,
                  'additional_info_needed',
                  'finder',
                )
              }
              onClick={() => {
                void onDecision(
                  claim,
                  'additional_info_needed',
                  reviewerNote || 'Please share one more identifying detail.',
                );
              }}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Request More Info
            </button>

            <button
              type="button"
              disabled={!canTransitionClaimStatus(claim.status, 'approved', 'finder')}
              onClick={() => {
                void onDecision(
                  claim,
                  'approved',
                  reviewerNote || 'Ownership verified manually by finder.',
                );
              }}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Approve Claim
            </button>

            <button
              type="button"
              disabled={!canTransitionClaimStatus(claim.status, 'returned', 'finder')}
              onClick={() => {
                void onDecision(
                  claim,
                  'returned',
                  reviewerNote || 'Item confirmed returned to owner.',
                );
              }}
              className="rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Confirm Returned
            </button>

            <button
              type="button"
              disabled={!canTransitionClaimStatus(claim.status, 'rejected', 'finder')}
              onClick={() => {
                void onDecision(
                  claim,
                  'rejected',
                  reviewerNote || 'Submitted details did not match private records.',
                );
              }}
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Reject
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 border-t border-slate-800/80 pt-2 text-[11px] text-slate-500">
          Only the item finder can approve, request info, or reject this claim.
        </p>
      )}
    </article>
  );
}
