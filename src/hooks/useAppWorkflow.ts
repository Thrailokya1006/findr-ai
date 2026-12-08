import { useCallback, useEffect, useMemo, useState } from 'react';
import { findRankedMatches } from '../lib/matchingEngine';
import {
  buildClaimReceivedNotification,
  buildPotentialMatchNotifications,
  buildVerificationUpdateNotification,
  filterAuthorizedNotifications,
} from '../lib/notifications';
import { SAMPLE_CLAIMS, SAMPLE_REPORTS } from '../lib/sampleData';
import {
  buildDeterministicClaimId,
  canAccessPrivateVerification,
  canTransitionClaimStatus,
  canTransitionReportStatus,
  toPublicVerificationPrompts,
  validateClaimSubmission,
} from '../lib/verificationWorkflow';
import type { AuthUserSummary } from '../services/authService';
import {
  createNotificationRecord,
  fetchUserNotifications,
  markNotificationRead,
} from '../services/notificationService';
import {
  fetchClaimsForUser,
  fetchPrivateVerificationForFinder,
  reviewClaimDecision,
  savePrivateVerificationQuestions,
  submitClaimAdditionalInfo,
  submitOwnershipClaim,
} from '../services/verificationService';
import type {
  AppNotification,
  ClaimAnswer,
  ClaimRecord,
  ClaimStatus,
  ItemReport,
  ItemStatus,
  VerificationQuestionSecret,
} from '../types';
import type { ValidatedReportPayload } from '../utils/validation';
import { useReports } from './useReports';

export const DEMO_USER_ID = 'sample-user-1';
export const DEMO_USER_NAME = 'Alex M. (Sample)';

export function useAppWorkflow(user: AuthUserSummary | null, firebaseReady: boolean) {
  const isDemoMode = !firebaseReady;
  const publicFeed = useReports({ mode: 'public' });
  const myFeed = useReports({ mode: 'mine', userId: user?.uid ?? null });

  const [demoReports, setDemoReports] = useState<ItemReport[]>(SAMPLE_REPORTS);
  const [demoClaims, setDemoClaims] = useState<ClaimRecord[]>(SAMPLE_CLAIMS);
  const [demoPrivateVerifications, setDemoPrivateVerifications] = useState<
    Record<string, { finderId: string; questions: VerificationQuestionSecret[] }>
  >({});
  const [demoNotifications, setDemoNotifications] = useState<AppNotification[]>(() => {
    const firstSample = SAMPLE_REPORTS[0];
    if (!firstSample) {
      return [];
    }
    return buildPotentialMatchNotifications(
      firstSample,
      findRankedMatches(firstSample, SAMPLE_REPORTS),
    );
  });
  const [liveClaims, setLiveClaims] = useState<ClaimRecord[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<AppNotification[]>([]);

  const refreshLiveClaimsAndNotifications = useCallback(async () => {
    if (!firebaseReady || !user) {
      setLiveClaims([]);
      setLiveNotifications([]);
      return;
    }
    try {
      const [fetchedClaims, fetchedNotifs] = await Promise.all([
        fetchClaimsForUser(user.uid),
        fetchUserNotifications(user.uid),
      ]);
      setLiveClaims(fetchedClaims);
      setLiveNotifications(fetchedNotifs);
    } catch {
      setLiveClaims([]);
      setLiveNotifications([]);
    }
  }, [firebaseReady, user]);

  useEffect(() => {
    void refreshLiveClaimsAndNotifications();
  }, [refreshLiveClaimsAndNotifications]);

  const activeUserId = user?.uid ?? DEMO_USER_ID;
  const activeUserName = user?.displayName ?? DEMO_USER_NAME;
  const activeReports = isDemoMode ? demoReports : publicFeed.reports;
  const activeClaims = isDemoMode ? demoClaims : liveClaims;
  const activeNotifications = useMemo(
    () =>
      filterAuthorizedNotifications(
        isDemoMode ? demoNotifications : liveNotifications,
        activeUserId,
      ),
    [isDemoMode, demoNotifications, liveNotifications, activeUserId],
  );
  const unreadNotificationsCount = activeNotifications.filter((n) => !n.read).length;

  const myActiveReports = useMemo(
    () =>
      isDemoMode
        ? demoReports.filter((report) => report.reporterId === DEMO_USER_ID)
        : myFeed.reports,
    [isDemoMode, demoReports, myFeed.reports],
  );

  const handleReportCreated = (created: ItemReport) => {
    if (isDemoMode) {
      const matches = findRankedMatches(created, demoReports);
      const matchNotifs = buildPotentialMatchNotifications(created, matches);
      if (matchNotifs.length > 0) {
        setDemoNotifications((prev) => [...matchNotifs, ...prev]);
      }
      return;
    }

    const matches = findRankedMatches(created, publicFeed.reports);
    const matchNotifs = buildPotentialMatchNotifications(created, matches);
    for (const notif of matchNotifs) {
      void createNotificationRecord(notif).catch(() => undefined);
    }
    void publicFeed.refresh();
    void myFeed.refresh();
    void refreshLiveClaimsAndNotifications();
  };

  const handleCreateDemoReport = (
    payload: ValidatedReportPayload,
    imageFile: File | null,
    submissionToken: string,
    privateQuestions: VerificationQuestionSecret[] = [],
  ): ItemReport => {
    const now = new Date().toISOString();
    const previewUrl =
      imageFile && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(imageFile)
        : null;

    const reportId = `demo-${submissionToken}`;
    const publicPrompts =
      payload.type === 'found' ? toPublicVerificationPrompts(privateQuestions) : [];

    if (payload.type === 'found' && privateQuestions.length > 0) {
      setDemoPrivateVerifications((prev) => ({
        ...prev,
        [reportId]: { finderId: DEMO_USER_ID, questions: privateQuestions },
      }));
    }

    const created: ItemReport = {
      id: reportId,
      type: payload.type,
      status: 'open',
      title: payload.title,
      description: payload.description,
      category: payload.category,
      locationText: payload.locationText,
      eventDate: payload.eventDate,
      colors: payload.colors,
      brand: payload.brand,
      tags: payload.tags,
      imageUrl: previewUrl,
      imageStoragePath: null,
      imageHash: null,
      aiCharacteristics: payload.aiCharacteristics ?? null,
      reporterId: DEMO_USER_ID,
      reporterDisplayName: DEMO_USER_NAME,
      hasVerificationQuestions: publicPrompts.length > 0,
      verificationPrompts: publicPrompts,
      activeClaimId: null,
      createdAt: now,
      updatedAt: now,
    };

    setDemoReports((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateDemoStatus = (
    targetReport: ItemReport,
    nextStatus: ItemStatus,
  ): Promise<void> => {
    if (!canTransitionReportStatus(targetReport.status, nextStatus)) {
      return Promise.reject(
        new Error(
          `Invalid status transition from "${targetReport.status}" to "${nextStatus}".`,
        ),
      );
    }

    setDemoReports((prev) =>
      prev.map((item) =>
        item.id === targetReport.id
          ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
          : item,
      ),
    );
    return Promise.resolve();
  };

  const handleSubmitClaim = async (input: {
    report: ItemReport;
    answers: ClaimAnswer[];
    claimantNote: string;
  }): Promise<{ ok: boolean; message: string }> => {
    if (!isDemoMode) {
      if (!user) {
        return {
          ok: false,
          message: 'Please sign in before submitting an ownership claim.',
        };
      }
      const savedClaim = await submitOwnershipClaim({
        report: input.report,
        claimant: user,
        answers: input.answers,
        claimantNote: input.claimantNote,
        existingClaims: liveClaims,
      });
      await createNotificationRecord(
        buildClaimReceivedNotification(savedClaim, input.report.title),
      ).catch(() => undefined);
      await refreshLiveClaimsAndNotifications();
      return {
        ok: true,
        message: 'Verification answers submitted to Firestore for manual finder review.',
      };
    }

    const validation = validateClaimSubmission({
      report: input.report,
      claimantId: activeUserId,
      answers: input.answers,
      existingClaims: demoClaims,
    });
    if (!validation.valid) {
      return { ok: false, message: validation.error ?? 'Unable to submit claim.' };
    }

    const now = new Date().toISOString();
    const newClaim: ClaimRecord = {
      id: buildDeterministicClaimId(input.report.id, activeUserId),
      reportId: input.report.id,
      finderId: input.report.reporterId,
      claimantId: activeUserId,
      claimantDisplayName: activeUserName,
      status: 'submitted',
      answers: input.answers,
      claimantNote: input.claimantNote,
      followUpNote: null,
      reviewerNote: null,
      reviewMode: 'manual_finder_review',
      createdAt: now,
      updatedAt: now,
    };

    setDemoClaims((prev) => [newClaim, ...prev]);
    setDemoNotifications((prev) => [
      buildClaimReceivedNotification(newClaim, input.report.title, now),
      ...prev,
    ]);
    setDemoReports((prev) =>
      prev.map((item) =>
        item.id === input.report.id
          ? {
              ...item,
              status: 'claim_pending',
              activeClaimId: newClaim.id,
              updatedAt: now,
            }
          : item,
      ),
    );

    return {
      ok: true,
      message:
        'Verification answers submitted to the manual review queue. Expected answers remain private.',
    };
  };

  const handleSubmitFollowUp = async (
    claim: ClaimRecord,
    followUpNote: string,
  ): Promise<{ ok: boolean; message: string }> => {
    if (!isDemoMode) {
      await submitClaimAdditionalInfo(claim, activeUserId, followUpNote);
      await refreshLiveClaimsAndNotifications();
      return {
        ok: true,
        message: 'Additional details sent to the finder for manual review.',
      };
    }

    if (
      claim.claimantId !== activeUserId ||
      !canTransitionClaimStatus(claim.status, 'under_review', 'claimant')
    ) {
      return {
        ok: false,
        message: 'Cannot submit follow-up information for this claim.',
      };
    }

    setDemoClaims((prev) =>
      prev.map((c) =>
        c.id === claim.id
          ? {
              ...c,
              followUpNote,
              status: 'under_review',
              updatedAt: new Date().toISOString(),
            }
          : c,
      ),
    );
    return {
      ok: true,
      message: 'Additional details submitted to the manual review queue.',
    };
  };

  const handleReviewClaim = async (
    claimId: string,
    nextStatus: ClaimStatus,
    reviewerNote: string,
  ): Promise<void> => {
    if (!isDemoMode) {
      const target = liveClaims.find((c) => c.id === claimId);
      if (!target) {
        throw new Error('Claim record not found.');
      }
      await reviewClaimDecision(target, activeUserId, nextStatus, reviewerNote);
      const reportTitle =
        publicFeed.reports.find((r) => r.id === target.reportId)?.title ?? 'Found Item';
      await createNotificationRecord(
        buildVerificationUpdateNotification(
          { ...target, reviewerNote },
          nextStatus,
          reportTitle,
        ),
      ).catch(() => undefined);
      await Promise.all([
        refreshLiveClaimsAndNotifications(),
        publicFeed.refresh(),
        myFeed.refresh(),
      ]);
      return;
    }

    const now = new Date().toISOString();
    const targetClaim = demoClaims.find((claim) => claim.id === claimId);
    if (!targetClaim) {
      throw new Error('Claim record not found.');
    }
    if (targetClaim.finderId !== activeUserId) {
      throw new Error('Only the finder can review this claim.');
    }
    if (!canTransitionClaimStatus(targetClaim.status, nextStatus, 'finder')) {
      throw new Error(`Invalid status transition to "${nextStatus}".`);
    }

    setDemoClaims((prev) =>
      prev.map((claim) =>
        claim.id === claimId
          ? { ...claim, status: nextStatus, reviewerNote, updatedAt: now }
          : claim,
      ),
    );

    const targetReportTitle =
      demoReports.find((r) => r.id === targetClaim.reportId)?.title ?? 'Found Item';
    setDemoNotifications((prev) => [
      buildVerificationUpdateNotification(
        { ...targetClaim, reviewerNote },
        nextStatus,
        targetReportTitle,
        now,
      ),
      ...prev,
    ]);

    const nextReportStatus: ItemStatus =
      nextStatus === 'returned'
        ? 'returned'
        : nextStatus === 'rejected'
          ? 'open'
          : 'claim_pending';

    setDemoReports((prev) =>
      prev.map((report) =>
        report.id === targetClaim.reportId
          ? {
              ...report,
              status: nextReportStatus,
              activeClaimId: nextStatus === 'rejected' ? null : report.activeClaimId,
              updatedAt: now,
            }
          : report,
      ),
    );
  };

  const handleLoadFinderQuestions = async (
    reportId: string,
  ): Promise<VerificationQuestionSecret[]> => {
    if (!isDemoMode) {
      const record = await fetchPrivateVerificationForFinder(reportId, activeUserId);
      return record?.questions ?? [];
    }

    const stored = demoPrivateVerifications[reportId];
    if (!stored || !canAccessPrivateVerification(stored.finderId, activeUserId)) {
      return [];
    }
    return stored.questions;
  };

  const handleSaveFinderQuestions = async (
    reportId: string,
    questions: VerificationQuestionSecret[],
  ): Promise<{ ok: boolean; message: string }> => {
    if (!isDemoMode) {
      await savePrivateVerificationQuestions(reportId, activeUserId, questions);
      await Promise.all([publicFeed.refresh(), myFeed.refresh()]);
      return {
        ok: true,
        message: 'Private verification questions saved in privateVerifications.',
      };
    }

    setDemoPrivateVerifications((prev) => ({
      ...prev,
      [reportId]: { finderId: activeUserId, questions },
    }));
    const prompts = toPublicVerificationPrompts(questions);
    setDemoReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              hasVerificationQuestions: prompts.length > 0,
              verificationPrompts: prompts,
            }
          : r,
      ),
    );

    return {
      ok: true,
      message: 'Private verification questions updated in isolated session storage.',
    };
  };

  const handleMarkNotificationRead = (notification: AppNotification) => {
    if (notification.recipientId !== activeUserId) {
      return;
    }
    if (isDemoMode) {
      setDemoNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)),
      );
      return;
    }
    void markNotificationRead(
      notification.id,
      activeUserId,
      notification.recipientId,
    ).then(() => refreshLiveClaimsAndNotifications());
  };

  const handleMarkAllNotificationsRead = () => {
    if (isDemoMode) {
      setDemoNotifications((prev) =>
        prev.map((n) => (n.recipientId === activeUserId ? { ...n, read: true } : n)),
      );
      return;
    }
    const unread = liveNotifications.filter(
      (n) => !n.read && n.recipientId === activeUserId,
    );
    void Promise.all(
      unread.map((n) => markNotificationRead(n.id, activeUserId, n.recipientId)),
    ).then(() => refreshLiveClaimsAndNotifications());
  };

  return {
    isDemoMode,
    activeUserId,
    activeUserName,
    publicFeed,
    myFeed,
    activeReports,
    myActiveReports,
    activeClaims,
    activeNotifications,
    unreadNotificationsCount,
    handleReportCreated,
    handleCreateDemoReport,
    handleUpdateDemoStatus,
    handleSubmitClaim,
    handleSubmitFollowUp,
    handleReviewClaim,
    handleLoadFinderQuestions,
    handleSaveFinderQuestions,
    handleMarkNotificationRead,
    handleMarkAllNotificationsRead,
  };
}
