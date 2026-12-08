import { SCORE_THRESHOLDS } from '../config/scoring';
import type {
  AppNotification,
  ClaimRecord,
  ClaimStatus,
  ItemReport,
  MatchCandidate,
} from '../types';
import { CLAIM_STATUS_LABELS } from './verificationWorkflow';

export const NOTIFICATION_TYPE_LABELS: Record<AppNotification['type'], string> = {
  potential_match: 'Potential Match',
  claim_received: 'Claim Received',
  verification_status: 'Verification Update',
  recovery_confirmed: 'Recovery Confirmed',
};

export function filterAuthorizedNotifications(
  notifications: readonly AppNotification[],
  userId: string | null | undefined,
): AppNotification[] {
  if (!userId) {
    return [];
  }
  return notifications
    .filter((item) => item.recipientId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function buildPotentialMatchNotifications(
  sourceReport: ItemReport,
  matches: readonly MatchCandidate[],
  nowIso: string = new Date().toISOString(),
): AppNotification[] {
  const strongOrPossible = matches.filter(
    (m) => m.score >= SCORE_THRESHOLDS.possibleMatchMin,
  );

  return strongOrPossible.slice(0, 3).map((match) => ({
    id: `match_${sourceReport.reporterId}_${sourceReport.id}_${match.candidateReport.id}`,
    recipientId: sourceReport.reporterId,
    actorId: sourceReport.reporterId,
    type: 'potential_match',
    title: `${match.confidenceLabel} (${String(match.score)}/100)`,
    message: `Your ${sourceReport.type} report "${sourceReport.title}" overlaps with ${match.candidateReport.type} report "${match.candidateReport.title}".`,
    reportId: sourceReport.id,
    claimId: null,
    read: false,
    createdAt: nowIso,
  }));
}

export function buildClaimReceivedNotification(
  claim: ClaimRecord,
  reportTitle: string,
  nowIso: string = new Date().toISOString(),
): AppNotification {
  return {
    id: `claim_received_${claim.id}`,
    recipientId: claim.finderId,
    actorId: claim.claimantId,
    type: 'claim_received',
    title: 'New Ownership Claim Received',
    message: `${claim.claimantDisplayName} submitted verification answers for "${reportTitle}". Review manually in Verification.`,
    reportId: claim.reportId,
    claimId: claim.id,
    read: false,
    createdAt: nowIso,
  };
}

export function buildVerificationUpdateNotification(
  claim: ClaimRecord,
  nextStatus: ClaimStatus,
  reportTitle: string,
  nowIso: string = new Date().toISOString(),
): AppNotification {
  const isRecovered = nextStatus === 'returned';
  const statusLabel = CLAIM_STATUS_LABELS[nextStatus];

  return {
    id: `claim_${nextStatus}_${claim.id}_${String(Date.parse(nowIso) || 0)}`,
    recipientId: claim.claimantId,
    actorId: claim.finderId,
    type: isRecovered ? 'recovery_confirmed' : 'verification_status',
    title: isRecovered
      ? 'Recovery Confirmed — Marked Returned'
      : `Claim Status: ${statusLabel}`,
    message: isRecovered
      ? `The finder confirmed return of "${reportTitle}". Case marked returned.`
      : `Your claim on "${reportTitle}" is now "${statusLabel}".${claim.reviewerNote ? ` Note: ${claim.reviewerNote}` : ''}`,
    reportId: claim.reportId,
    claimId: claim.id,
    read: false,
    createdAt: nowIso,
  };
}
