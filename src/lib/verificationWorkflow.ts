import type {
  ClaimAnswer,
  ClaimRecord,
  ClaimStatus,
  ItemReport,
  ItemStatus,
  VerificationQuestionPrompt,
  VerificationQuestionSecret,
} from '../types';

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  submitted: 'Pending Review',
  under_review: 'Under Review',
  additional_info_needed: 'Additional Information Needed',
  approved: 'Approved',
  rejected: 'Rejected',
  returned: 'Returned',
};

export interface VerificationQuestionDraft {
  id: string;
  prompt: string;
  hint: string;
  expectedAnswer: string;
}

const MAX_QUESTIONS = 5;
const PROMPT_MIN = 5;
const PROMPT_MAX = 200;
const ANSWER_MIN = 1;
const ANSWER_MAX = 120;

export function buildDeterministicClaimId(reportId: string, claimantId: string): string {
  return `${reportId}_${claimantId}`;
}

export function validateFinderQuestions(drafts: readonly VerificationQuestionDraft[]): {
  valid: boolean;
  error: string | null;
  questions: VerificationQuestionSecret[];
} {
  const nonEmpty = drafts.filter(
    (d) =>
      d.prompt.trim().length > 0 ||
      d.expectedAnswer.trim().length > 0 ||
      d.hint.trim().length > 0,
  );

  if (nonEmpty.length === 0) {
    return { valid: true, error: null, questions: [] };
  }

  if (nonEmpty.length > MAX_QUESTIONS) {
    return {
      valid: false,
      error: `Add at most ${String(MAX_QUESTIONS)} verification questions.`,
      questions: [],
    };
  }

  const normalized: VerificationQuestionSecret[] = [];
  for (let i = 0; i < nonEmpty.length; i += 1) {
    const draft = nonEmpty[i];
    if (!draft) {
      continue;
    }
    const prompt = draft.prompt.trim();
    const expectedAnswer = draft.expectedAnswer.trim();
    const hint = draft.hint.trim();

    if (prompt.length < PROMPT_MIN || prompt.length > PROMPT_MAX) {
      return {
        valid: false,
        error: `Question ${String(i + 1)} prompt must be ${String(PROMPT_MIN)}–${String(PROMPT_MAX)} characters.`,
        questions: [],
      };
    }

    if (expectedAnswer.length < ANSWER_MIN || expectedAnswer.length > ANSWER_MAX) {
      return {
        valid: false,
        error: `Question ${String(i + 1)} requires a private expected answer (1–${String(ANSWER_MAX)} characters).`,
        questions: [],
      };
    }

    normalized.push({
      id: draft.id || `vq-${String(i + 1)}`,
      prompt,
      ...(hint ? { hint: hint.slice(0, 120) } : {}),
      expectedAnswer,
    });
  }

  return { valid: true, error: null, questions: normalized };
}

/**
 * Strips `expectedAnswer` so only public-safe question prompts can ever reach
 * `reports/{reportId}` or a claimant's browser.
 */
export function toPublicVerificationPrompts(
  questions: readonly VerificationQuestionSecret[],
): VerificationQuestionPrompt[] {
  return questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    ...(q.hint ? { hint: q.hint } : {}),
  }));
}

export function validateClaimSubmission(input: {
  report: ItemReport;
  claimantId: string;
  answers: readonly ClaimAnswer[];
  existingClaims: readonly ClaimRecord[];
  extraPayload?: Record<string, unknown>;
}): { valid: boolean; error: string | null } {
  if (input.report.type !== 'found') {
    return {
      valid: false,
      error: 'Ownership claims can only be initiated against Found item reports.',
    };
  }

  if (input.report.status === 'returned' || input.report.status === 'archived') {
    return {
      valid: false,
      error: 'This item report is already closed or returned.',
    };
  }

  if (input.report.reporterId === input.claimantId) {
    return {
      valid: false,
      error: 'You cannot submit an ownership claim on your own Found report.',
    };
  }

  if (
    input.extraPayload &&
    ('verificationScore' in input.extraPayload ||
      'clientScore' in input.extraPayload ||
      'expectedAnswer' in input.extraPayload)
  ) {
    return {
      valid: false,
      error: 'Client-calculated verification scores or expected answers are prohibited.',
    };
  }

  const repeatedBySameUser = input.existingClaims.some(
    (c) => c.reportId === input.report.id && c.claimantId === input.claimantId,
  );
  if (repeatedBySameUser) {
    return {
      valid: false,
      error:
        'You have already submitted a claim for this report. Repeated submissions are blocked.',
    };
  }

  const conflictingActiveClaim =
    Boolean(input.report.activeClaimId) ||
    input.existingClaims.some(
      (c) =>
        c.reportId === input.report.id &&
        (c.status === 'submitted' ||
          c.status === 'under_review' ||
          c.status === 'additional_info_needed' ||
          c.status === 'approved'),
    );

  if (conflictingActiveClaim) {
    return {
      valid: false,
      error: 'Another active claim is already under review for this item.',
    };
  }

  if (input.answers.length === 0) {
    return {
      valid: false,
      error: 'Answer at least one verification question before submitting.',
    };
  }

  for (const answer of input.answers) {
    const text = answer.answerText.trim();
    if (text.length < 2 || text.length > 300) {
      return {
        valid: false,
        error: 'Each verification answer must be between 2 and 300 characters.',
      };
    }
  }

  return { valid: true, error: null };
}

export function canTransitionClaimStatus(
  currentStatus: ClaimStatus,
  nextStatus: ClaimStatus,
  actorRole: 'finder' | 'claimant',
): boolean {
  if (actorRole === 'claimant') {
    return currentStatus === 'additional_info_needed' && nextStatus === 'under_review';
  }

  switch (currentStatus) {
    case 'submitted':
      return (
        nextStatus === 'under_review' ||
        nextStatus === 'additional_info_needed' ||
        nextStatus === 'approved' ||
        nextStatus === 'rejected'
      );
    case 'under_review':
      return (
        nextStatus === 'additional_info_needed' ||
        nextStatus === 'approved' ||
        nextStatus === 'rejected'
      );
    case 'additional_info_needed':
      return (
        nextStatus === 'under_review' ||
        nextStatus === 'approved' ||
        nextStatus === 'rejected'
      );
    case 'approved':
      return nextStatus === 'returned' || nextStatus === 'rejected';
    case 'rejected':
    case 'returned':
      return false;
  }
}

export function canAccessPrivateVerification(
  finderId: string,
  requesterId: string | null | undefined,
): boolean {
  return Boolean(requesterId) && requesterId === finderId;
}

export function canTransitionReportStatus(
  currentStatus: ItemStatus,
  nextStatus: ItemStatus,
): boolean {
  if (currentStatus === nextStatus) {
    return false;
  }

  switch (currentStatus) {
    case 'open':
      return (
        nextStatus === 'claim_pending' ||
        nextStatus === 'returned' ||
        nextStatus === 'archived'
      );
    case 'claim_pending':
      return nextStatus === 'open' || nextStatus === 'returned';
    case 'returned':
      return nextStatus === 'archived';
    case 'archived':
      return false;
  }
}
