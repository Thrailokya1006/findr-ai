import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { requireFirebaseServices } from '../config/firebase';
import {
  buildDeterministicClaimId,
  canAccessPrivateVerification,
  canTransitionClaimStatus,
  toPublicVerificationPrompts,
  validateClaimSubmission,
} from '../lib/verificationWorkflow';
import type {
  ClaimAnswer,
  ClaimRecord,
  ClaimStatus,
  ItemReport,
  ItemStatus,
  PrivateVerificationRecord,
  VerificationQuestionSecret,
} from '../types';
import type { AuthUserSummary } from './authService';

const PRIVATE_VERIFICATIONS_COLLECTION = 'privateVerifications';
const CLAIMS_COLLECTION = 'claims';
const REPORTS_COLLECTION = 'reports';
const MAX_CLAIMS_QUERY_LIMIT = 30;

const VALID_CLAIM_STATUSES: readonly ClaimStatus[] = [
  'submitted',
  'under_review',
  'additional_info_needed',
  'approved',
  'rejected',
  'returned',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function mapFirestoreClaimDoc(id: string, raw: unknown): ClaimRecord | null {
  if (!isRecord(raw)) {
    return null;
  }

  const rawStatus = asString(raw.status, 'submitted');
  const status: ClaimStatus = VALID_CLAIM_STATUSES.includes(rawStatus as ClaimStatus)
    ? (rawStatus as ClaimStatus)
    : 'submitted';

  const answersRaw = Array.isArray(raw.answers) ? raw.answers : [];
  const answers: ClaimAnswer[] = answersRaw
    .filter(isRecord)
    .map((entry) => ({
      questionId: asString(entry.questionId),
      prompt: asString(entry.prompt),
      answerText: asString(entry.answerText),
    }))
    .filter((entry) => entry.questionId.length > 0 && entry.answerText.length > 0);

  return {
    id,
    reportId: asString(raw.reportId),
    finderId: asString(raw.finderId),
    claimantId: asString(raw.claimantId),
    claimantDisplayName: asString(raw.claimantDisplayName, 'Claimant'),
    status,
    answers,
    claimantNote: asString(raw.claimantNote),
    followUpNote: typeof raw.followUpNote === 'string' ? raw.followUpNote : null,
    reviewerNote: typeof raw.reviewerNote === 'string' ? raw.reviewerNote : null,
    reviewMode: 'manual_finder_review',
    createdAt: asString(raw.createdAt),
    updatedAt: asString(raw.updatedAt),
  };
}

export async function savePrivateVerificationQuestions(
  reportId: string,
  finderId: string,
  questions: readonly VerificationQuestionSecret[],
): Promise<void> {
  const { db } = requireFirebaseServices();
  const now = new Date().toISOString();

  await setDoc(doc(db, PRIVATE_VERIFICATIONS_COLLECTION, reportId), {
    reportId,
    finderId,
    questions: [...questions],
    createdAt: now,
    updatedAt: now,
  });

  await updateDoc(doc(db, REPORTS_COLLECTION, reportId), {
    hasVerificationQuestions: questions.length > 0,
    verificationPrompts: toPublicVerificationPrompts(questions),
    updatedAt: now,
  });
}

export async function fetchPrivateVerificationForFinder(
  reportId: string,
  requesterId: string,
): Promise<PrivateVerificationRecord | null> {
  const { db } = requireFirebaseServices();
  const snap = await getDoc(doc(db, PRIVATE_VERIFICATIONS_COLLECTION, reportId));
  if (!snap.exists()) {
    return null;
  }

  const raw = snap.data();
  if (!isRecord(raw)) {
    return null;
  }

  const finderId = asString(raw.finderId);
  if (!canAccessPrivateVerification(finderId, requesterId)) {
    throw new Error(
      'Unauthorized: only the report finder can access private verification answers.',
    );
  }

  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const questions: VerificationQuestionSecret[] = rawQuestions
    .filter(isRecord)
    .map((q) => ({
      id: asString(q.id),
      prompt: asString(q.prompt),
      ...(typeof q.hint === 'string' && q.hint.trim() ? { hint: q.hint } : {}),
      expectedAnswer: asString(q.expectedAnswer),
    }))
    .filter((q) => q.id.length > 0 && q.prompt.length > 0);

  return {
    reportId: asString(raw.reportId, reportId),
    finderId,
    questions,
    createdAt: asString(raw.createdAt),
    updatedAt: asString(raw.updatedAt),
  };
}

export async function submitOwnershipClaim(input: {
  report: ItemReport;
  claimant: AuthUserSummary;
  answers: ClaimAnswer[];
  claimantNote: string;
  existingClaims: readonly ClaimRecord[];
}): Promise<ClaimRecord> {
  const validation = validateClaimSubmission({
    report: input.report,
    claimantId: input.claimant.uid,
    answers: input.answers,
    existingClaims: input.existingClaims,
  });

  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid ownership claim submission.');
  }

  const { db } = requireFirebaseServices();
  const claimId = buildDeterministicClaimId(input.report.id, input.claimant.uid);
  const claimRef = doc(db, CLAIMS_COLLECTION, claimId);
  const now = new Date().toISOString();

  const claimDoc = {
    reportId: input.report.id,
    finderId: input.report.reporterId,
    claimantId: input.claimant.uid,
    claimantDisplayName: input.claimant.displayName,
    status: 'submitted' as const,
    answers: input.answers,
    claimantNote: input.claimantNote.trim(),
    followUpNote: null,
    reviewerNote: null,
    reviewMode: 'manual_finder_review' as const,
    createdAt: now,
    updatedAt: now,
  };

  await runTransaction(db, async (tx) => {
    const existingSnap = await tx.get(claimRef);
    if (existingSnap.exists()) {
      throw new Error(
        'You have already submitted a claim for this report. Repeated submissions are blocked.',
      );
    }
    tx.set(claimRef, claimDoc);
  });

  return {
    id: claimId,
    ...claimDoc,
  };
}

export async function fetchClaimsForUser(userId: string): Promise<ClaimRecord[]> {
  const { db } = requireFirebaseServices();
  const claimsCol = collection(db, CLAIMS_COLLECTION);

  const [finderSnap, claimantSnap] = await Promise.all([
    getDocs(
      query(
        claimsCol,
        where('finderId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(MAX_CLAIMS_QUERY_LIMIT),
      ),
    ),
    getDocs(
      query(
        claimsCol,
        where('claimantId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(MAX_CLAIMS_QUERY_LIMIT),
      ),
    ),
  ]);

  const merged = new Map<string, ClaimRecord>();
  for (const snap of [...finderSnap.docs, ...claimantSnap.docs]) {
    const mapped = mapFirestoreClaimDoc(snap.id, snap.data());
    if (mapped) {
      merged.set(mapped.id, mapped);
    }
  }

  return [...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function submitClaimAdditionalInfo(
  claim: ClaimRecord,
  claimantId: string,
  followUpNote: string,
): Promise<void> {
  if (claim.claimantId !== claimantId) {
    throw new Error('Only the claimant can respond to additional info requests.');
  }

  if (!canTransitionClaimStatus(claim.status, 'under_review', 'claimant')) {
    throw new Error(
      'Additional information can only be submitted when requested by the finder.',
    );
  }

  const trimmed = followUpNote.trim();
  if (trimmed.length < 3) {
    throw new Error('Please provide at least 3 characters of additional information.');
  }

  const { db } = requireFirebaseServices();
  await updateDoc(doc(db, CLAIMS_COLLECTION, claim.id), {
    followUpNote: trimmed.slice(0, 600),
    status: 'under_review',
    updatedAt: new Date().toISOString(),
  });
}

export async function reviewClaimDecision(
  claim: ClaimRecord,
  finderId: string,
  nextStatus: ClaimStatus,
  reviewerNote: string,
): Promise<void> {
  if (claim.finderId !== finderId) {
    throw new Error('Unauthorized: only the finder can review this claim.');
  }

  if (!canTransitionClaimStatus(claim.status, nextStatus, 'finder')) {
    throw new Error(
      `Invalid status transition from "${claim.status}" to "${nextStatus}".`,
    );
  }

  const { db } = requireFirebaseServices();
  const now = new Date().toISOString();
  const claimRef = doc(db, CLAIMS_COLLECTION, claim.id);
  const reportRef = doc(db, REPORTS_COLLECTION, claim.reportId);

  const nextReportStatus: ItemStatus =
    nextStatus === 'returned'
      ? 'returned'
      : nextStatus === 'rejected'
        ? 'open'
        : 'claim_pending';

  await runTransaction(db, async (tx) => {
    const claimSnap = await tx.get(claimRef);
    if (!claimSnap.exists()) {
      throw new Error('Claim record no longer exists.');
    }

    tx.update(claimRef, {
      status: nextStatus,
      reviewerNote: reviewerNote.trim() || null,
      updatedAt: now,
    });

    tx.update(reportRef, {
      status: nextReportStatus,
      activeClaimId: nextStatus === 'rejected' ? null : claim.id,
      updatedAt: now,
    });
  });
}
