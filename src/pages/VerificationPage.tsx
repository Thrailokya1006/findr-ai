import { useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ClaimReviewCard } from '../components/ClaimReviewCard';
import { VerificationQuestionsEditor } from '../components/VerificationQuestionsEditor';
import {
  CLAIM_STATUS_LABELS,
  validateFinderQuestions,
  type VerificationQuestionDraft,
} from '../lib/verificationWorkflow';
import type {
  ClaimAnswer,
  ClaimRecord,
  ClaimStatus,
  ItemReport,
  VerificationQuestionPrompt,
  VerificationQuestionSecret,
} from '../types';

interface VerificationPageProps {
  reports: ItemReport[];
  claims: ClaimRecord[];
  selectedFoundReportId: string | null;
  currentUserId: string;
  currentUserName: string;
  isDemoMode: boolean;
  onSelectFoundReport: (reportId: string) => void;
  onSubmitClaim: (input: {
    report: ItemReport;
    answers: ClaimAnswer[];
    claimantNote: string;
  }) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onSubmitFollowUp?: (
    claim: ClaimRecord,
    followUpNote: string,
  ) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onReviewClaim: (
    claimId: string,
    nextStatus: ClaimStatus,
    reviewerNote: string,
  ) => Promise<void> | void;
  onLoadFinderQuestions?: (
    reportId: string,
  ) => Promise<VerificationQuestionSecret[]> | VerificationQuestionSecret[];
  onSaveFinderQuestions?: (
    reportId: string,
    questions: VerificationQuestionSecret[],
  ) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
}

const DEFAULT_PROMPTS: VerificationQuestionPrompt[] = [
  {
    id: 'default-q1',
    prompt:
      'Describe one hidden or non-public detail about this item (e.g. contents, engraving, or serial suffix).',
  },
  {
    id: 'default-q2',
    prompt: 'Approximately when and where do you believe the item was lost?',
  },
];

export function VerificationPage({
  reports,
  claims,
  selectedFoundReportId,
  currentUserId,
  isDemoMode,
  onSelectFoundReport,
  onSubmitClaim,
  onSubmitFollowUp,
  onReviewClaim,
  onLoadFinderQuestions,
  onSaveFinderQuestions,
}: VerificationPageProps) {
  const foundReports = useMemo(
    () => reports.filter((r) => r.type === 'found' && r.status !== 'archived'),
    [reports],
  );

  const myFoundReports = useMemo(
    () => foundReports.filter((r) => r.reporterId === currentUserId),
    [foundReports, currentUserId],
  );

  const selectedReport = useMemo(() => {
    if (foundReports.length === 0) {
      return null;
    }
    return (
      foundReports.find((r) => r.id === selectedFoundReportId) ?? foundReports[0] ?? null
    );
  }, [foundReports, selectedFoundReportId]);

  const prompts = useMemo(() => {
    if (!selectedReport || selectedReport.verificationPrompts.length === 0) {
      return DEFAULT_PROMPTS;
    }
    return selectedReport.verificationPrompts;
  }, [selectedReport]);

  const [answerMap, setAnswerMap] = useState<Record<string, string>>({});
  const [claimantNote, setClaimantNote] = useState<string>('');
  const [followUpText, setFollowUpText] = useState<string>('');
  const [submittingClaim, setSubmittingClaim] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Finder question management state (only for reports owned by currentUserId)
  const [managedReportId, setManagedReportId] = useState<string>(
    myFoundReports[0]?.id ?? '',
  );
  const [questionDrafts, setQuestionDrafts] = useState<VerificationQuestionDraft[]>([]);
  const [finderStatusMsg, setFinderStatusMsg] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingQuestions, setSavingQuestions] = useState<boolean>(false);

  useEffect(() => {
    setAnswerMap({});
    setClaimantNote('');
    setFeedback(null);
  }, [selectedReport?.id]);

  useEffect(() => {
    if (!managedReportId && myFoundReports[0]) {
      setManagedReportId(myFoundReports[0].id);
    }
  }, [managedReportId, myFoundReports]);

  useEffect(() => {
    if (!managedReportId || !onLoadFinderQuestions) {
      return;
    }
    let cancelled = false;
    void Promise.resolve(onLoadFinderQuestions(managedReportId))
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        setQuestionDrafts(
          loaded.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            hint: q.hint ?? '',
            expectedAnswer: q.expectedAnswer,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setQuestionDrafts([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [managedReportId, onLoadFinderQuestions]);

  const myClaimOnSelected = useMemo(() => {
    if (!selectedReport) {
      return null;
    }
    return (
      claims.find(
        (c) => c.reportId === selectedReport.id && c.claimantId === currentUserId,
      ) ?? null
    );
  }, [claims, selectedReport, currentUserId]);

  const conflictingClaimOnSelected = useMemo(() => {
    if (!selectedReport) {
      return null;
    }
    return (
      claims.find(
        (c) =>
          c.reportId === selectedReport.id &&
          (c.status === 'submitted' ||
            c.status === 'under_review' ||
            c.status === 'additional_info_needed' ||
            c.status === 'approved'),
      ) ?? null
    );
  }, [claims, selectedReport]);

  const handleSubmitClaim = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedReport || submittingClaim) {
      return;
    }

    const answers: ClaimAnswer[] = prompts.map((p) => ({
      questionId: p.id,
      prompt: p.prompt,
      answerText: (answerMap[p.id] ?? '').trim(),
    }));

    if (answers.some((a) => a.answerText.length < 2)) {
      setFeedback({
        kind: 'error',
        text: 'Please provide an answer (at least 2 characters) for every verification question.',
      });
      return;
    }

    setSubmittingClaim(true);
    try {
      const result = await onSubmitClaim({
        report: selectedReport,
        answers,
        claimantNote: claimantNote.trim(),
      });

      setFeedback({
        kind: result.ok ? 'success' : 'error',
        text: result.message,
      });

      if (result.ok) {
        setAnswerMap({});
        setClaimantNote('');
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit ownership claim.',
      });
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleFollowUpSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!myClaimOnSelected || !onSubmitFollowUp) {
      return;
    }

    if (followUpText.trim().length < 3) {
      setFeedback({
        kind: 'error',
        text: 'Enter at least 3 characters of additional information.',
      });
      return;
    }

    const result = await onSubmitFollowUp(myClaimOnSelected, followUpText.trim());
    setFeedback({
      kind: result.ok ? 'success' : 'error',
      text: result.message,
    });
    if (result.ok) {
      setFollowUpText('');
    }
  };

  const handleSaveFinderQuestions = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!managedReportId || !onSaveFinderQuestions || savingQuestions) {
      return;
    }

    const validated = validateFinderQuestions(questionDrafts);
    if (!validated.valid) {
      setFinderStatusMsg({
        kind: 'error',
        text: validated.error ?? 'Invalid verification question fields.',
      });
      return;
    }

    setSavingQuestions(true);
    try {
      const result = await onSaveFinderQuestions(managedReportId, validated.questions);
      setFinderStatusMsg({
        kind: result.ok ? 'success' : 'error',
        text: result.message,
      });
    } catch (err) {
      setFinderStatusMsg({
        kind: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to save verification questions.',
      });
    } finally {
      setSavingQuestions(false);
    }
  };

  const handleDecision = async (
    claim: ClaimRecord,
    nextStatus: ClaimStatus,
    reviewerNote: string,
  ) => {
    setReviewError(null);
    try {
      await onReviewClaim(claim.id, nextStatus, reviewerNote);
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Unable to update claim decision.',
      );
    }
  };

  const claimBlocked =
    Boolean(myClaimOnSelected) ||
    Boolean(conflictingClaimOnSelected) ||
    Boolean(selectedReport?.activeClaimId) ||
    selectedReport?.reporterId === currentUserId;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Privacy-Separated Ownership Verification
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
            <Lock className="h-3 w-3" aria-hidden="true" />
            <span>
              {isDemoMode
                ? 'Manual Finder Review (Local Demo Session)'
                : 'Manual Finder Review (Firestore Rules Enforced)'}
            </span>
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
          Verify Ownership Without Exposing Expected Answers
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-300">
          Claimants see only question prompts and never receive expected answers or
          individual answer correctness feedback. Ownership is never approved
          automatically by AI or client scores—the finder reviews claims manually.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="claimant-section-heading"
          className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6"
        >
          <div className="flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <h2
              id="claimant-section-heading"
              className="text-base font-semibold text-white"
            >
              Submit Ownership Claim (Claimant)
            </h2>
          </div>

          {foundReports.length === 0 || !selectedReport ? (
            <p className="mt-4 text-xs text-slate-400">
              No found item reports are currently open for verification.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="verify-found-select"
                  className="block text-xs font-medium text-slate-200"
                >
                  Select found item
                </label>
                <select
                  id="verify-found-select"
                  value={selectedReport.id}
                  onChange={(event) => {
                    onSelectFoundReport(event.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  {foundReports.map((report) => (
                    <option key={report.id} value={report.id}>
                      {report.title} ({report.status.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>

              {myClaimOnSelected ? (
                <div
                  role="status"
                  className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">Your Claim Status:</span>
                    <span className="rounded-full border border-emerald-400/40 bg-slate-950 px-2.5 py-0.5 font-semibold text-emerald-300">
                      {CLAIM_STATUS_LABELS[myClaimOnSelected.status]}
                    </span>
                  </div>
                  <p className="text-slate-300">
                    Submitted answers are reviewed manually by the finder. Individual
                    answer scores and expected answers are never disclosed.
                  </p>
                  {myClaimOnSelected.reviewerNote ? (
                    <p className="text-slate-200">
                      Finder note: {myClaimOnSelected.reviewerNote}
                    </p>
                  ) : null}

                  {myClaimOnSelected.status === 'additional_info_needed' &&
                  onSubmitFollowUp ? (
                    <form
                      onSubmit={(event) => {
                        void handleFollowUpSubmit(event);
                      }}
                      className="mt-3 space-y-2 border-t border-emerald-500/20 pt-3"
                    >
                      <label
                        htmlFor="claimant-followup-input"
                        className="block font-medium text-amber-200"
                      >
                        Provide Additional Information Requested
                      </label>
                      <textarea
                        id="claimant-followup-input"
                        rows={2}
                        value={followUpText}
                        onChange={(event) => {
                          setFollowUpText(event.target.value);
                        }}
                        placeholder="Add clarifying details for the finder..."
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Send Additional Info
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : conflictingClaimOnSelected || selectedReport.activeClaimId ? (
                <div
                  role="status"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200"
                >
                  An active claim is already under review for this item. Repeated or
                  conflicting claims are blocked.
                </div>
              ) : null}

              {feedback ? (
                <div
                  role={feedback.kind === 'error' ? 'alert' : 'status'}
                  className={
                    feedback.kind === 'error'
                      ? 'flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200'
                      : 'flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200'
                  }
                >
                  {feedback.kind === 'error' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>{feedback.text}</span>
                </div>
              ) : null}

              <form
                onSubmit={(event) => {
                  void handleSubmitClaim(event);
                }}
                className="space-y-4"
              >
                {prompts.map((question, index) => (
                  <div key={question.id}>
                    <label
                      htmlFor={`verify-q-${question.id}`}
                      className="block text-xs font-medium text-slate-200"
                    >
                      Question {index + 1}: {question.prompt}
                    </label>
                    {question.hint ? (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Hint: {question.hint}
                      </p>
                    ) : null}
                    <input
                      id={`verify-q-${question.id}`}
                      type="text"
                      disabled={claimBlocked || submittingClaim}
                      value={answerMap[question.id] ?? ''}
                      onChange={(event) => {
                        setAnswerMap({
                          ...answerMap,
                          [question.id]: event.target.value,
                        });
                      }}
                      placeholder="Enter your private verification answer"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 disabled:opacity-50"
                    />
                  </div>
                ))}

                <div>
                  <label
                    htmlFor="verify-claimant-note"
                    className="block text-xs font-medium text-slate-200"
                  >
                    Additional context for the finder (optional)
                  </label>
                  <textarea
                    id="verify-claimant-note"
                    rows={2}
                    disabled={claimBlocked || submittingClaim}
                    value={claimantNote}
                    onChange={(event) => {
                      setClaimantNote(event.target.value);
                    }}
                    placeholder="Share safe handoff availability or extra context"
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={claimBlocked || submittingClaim}
                  className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {selectedReport.reporterId === currentUserId
                    ? 'You cannot claim your own found report'
                    : myClaimOnSelected
                      ? 'Claim Already Submitted'
                      : conflictingClaimOnSelected || selectedReport.activeClaimId
                        ? 'Active Claim Already In Review'
                        : submittingClaim
                          ? 'Submitting Answers...'
                          : 'Submit Verification Answers'}
                </button>
              </form>
            </div>
          )}
        </section>

        <section
          aria-labelledby="finder-review-heading"
          className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6"
        >
          <div className="flex items-center gap-2 text-emerald-400">
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <h2 id="finder-review-heading" className="text-base font-semibold text-white">
              Manual Finder Review Queue ({claims.length})
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Explicit manual review: compare claimant responses against your private
            records and update status safely.
          </p>

          {reviewError ? (
            <p role="alert" className="mt-3 text-xs text-rose-400">
              {reviewError}
            </p>
          ) : null}

          {claims.length === 0 ? (
            <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/60 p-8 text-center text-xs text-slate-400">
              No ownership claims submitted yet.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {claims.map((claim) => (
                <ClaimReviewCard
                  key={claim.id}
                  claim={claim}
                  targetReport={reports.find((r) => r.id === claim.reportId)}
                  currentUserId={currentUserId}
                  onDecision={handleDecision}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {myFoundReports.length > 0 && onSaveFinderQuestions ? (
        <section
          aria-labelledby="manage-questions-heading"
          className="rounded-2xl border border-slate-800 bg-[#0d1424] p-6"
        >
          <div className="flex items-center gap-2 text-emerald-400">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <h2
              id="manage-questions-heading"
              className="text-base font-semibold text-white"
            >
              Manage My Private Verification Questions (Finder Only)
            </h2>
          </div>

          <form
            onSubmit={(event) => {
              void handleSaveFinderQuestions(event);
            }}
            className="mt-4 space-y-4"
          >
            <div>
              <label
                htmlFor="manage-finder-report"
                className="block text-xs font-medium text-slate-200"
              >
                Found report to configure
              </label>
              <select
                id="manage-finder-report"
                value={managedReportId}
                onChange={(event) => {
                  setManagedReportId(event.target.value);
                }}
                className="mt-1.5 w-full max-w-md rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {myFoundReports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>

            {finderStatusMsg ? (
              <p
                role={finderStatusMsg.kind === 'error' ? 'alert' : 'status'}
                className={
                  finderStatusMsg.kind === 'error'
                    ? 'text-xs text-rose-400'
                    : 'text-xs text-emerald-300'
                }
              >
                {finderStatusMsg.text}
              </p>
            ) : null}

            <VerificationQuestionsEditor
              drafts={questionDrafts}
              idPrefix="mgr"
              disabled={savingQuestions}
              onChange={setQuestionDrafts}
            />

            <button
              type="submit"
              disabled={savingQuestions}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {savingQuestions
                ? 'Saving Private Questions...'
                : 'Save Verification Questions'}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
