import { describe, expect, it } from 'vitest';
import { findRankedMatches } from '../lib/matchingEngine';
import {
  buildClaimReceivedNotification,
  buildPotentialMatchNotifications,
  buildVerificationUpdateNotification,
  filterAuthorizedNotifications,
} from '../lib/notifications';
import {
  buildDeterministicClaimId,
  canTransitionClaimStatus,
  canTransitionReportStatus,
  toPublicVerificationPrompts,
  validateClaimSubmission,
  validateFinderQuestions,
} from '../lib/verificationWorkflow';
import type { ClaimRecord, ItemReport } from '../types';
import { validateExtractedCharacteristics } from '../utils/aiValidation';

describe('End-to-end FINDR.AI workflow (Lost -> AI -> Match -> Claim -> Review -> Recovery)', () => {
  it('completes full lifecycle with 1 Lost, 1 matching Found, 1 unrelated report, claim conflict guard, review, and recovery', () => {
    // 1. One Lost report with validated AI characteristics
    const lostAi = validateExtractedCharacteristics({
      likelyCategory: 'electronics',
      primaryColor: 'black',
      secondaryColors: ['grey'],
      brandOrText: 'Sony',
      shape: 'Over-ear wireless headphones',
      material: 'Matte plastic',
      distinctiveMarks: ['Silver lightning sticker on case'],
      accessories: ['Grey zip case'],
      tags: ['sony', 'headphones', 'sticker'],
      imageOrigin: 'photograph',
      analysisConfidence: 'high',
    });
    expect(lostAi).not.toBeNull();

    const lostReport: ItemReport = {
      id: 'lost-e2e-1',
      type: 'lost',
      status: 'open',
      title: 'Black Sony WH-1000XM5 Headphones',
      description: 'Lost in grey zip case with lightning sticker on hinge.',
      category: 'electronics',
      locationText: 'Central Library Floor 2',
      eventDate: '2026-12-06',
      colors: ['black', 'grey'],
      brand: 'Sony',
      tags: ['sony', 'headphones', 'sticker'],
      imageUrl: null,
      imageStoragePath: null,
      imageHash: 'hash-lost',
      aiCharacteristics: lostAi,
      reporterId: 'claimant-uid',
      reporterDisplayName: 'Alex',
      hasVerificationQuestions: false,
      verificationPrompts: [],
      activeClaimId: null,
      createdAt: '2026-12-06T12:00:00Z',
      updatedAt: '2026-12-06T12:00:00Z',
    };

    // 2. One matching Found report with isolated private verification questions
    const finderQuestions = validateFinderQuestions([
      {
        id: 'vq-1',
        prompt: 'What sticker is on the outside of the case?',
        hint: 'Near the zipper',
        expectedAnswer: 'Silver lightning bolt',
      },
    ]);
    expect(finderQuestions.valid).toBe(true);
    const publicPrompts = toPublicVerificationPrompts(finderQuestions.questions);

    const matchingFoundReport: ItemReport = {
      id: 'found-e2e-1',
      type: 'found',
      status: 'open',
      title: 'Sony Wireless Headphones in Grey Case',
      description: 'Found on study desk with small metallic sticker near zipper.',
      category: 'electronics',
      locationText: 'Central Library Floor 2',
      eventDate: '2026-12-06',
      colors: ['black', 'grey'],
      brand: 'Sony',
      tags: ['sony', 'headphones', 'sticker'],
      imageUrl: null,
      imageStoragePath: null,
      imageHash: 'hash-found',
      aiCharacteristics: lostAi,
      reporterId: 'finder-uid',
      reporterDisplayName: 'Jordan',
      hasVerificationQuestions: true,
      verificationPrompts: publicPrompts,
      activeClaimId: null,
      createdAt: '2026-12-06T14:00:00Z',
      updatedAt: '2026-12-06T14:00:00Z',
    };

    // Ensure expected answer is completely absent from public report
    expect(JSON.stringify(matchingFoundReport)).not.toContain('Silver lightning bolt');

    // 3. One deliberately unrelated report
    const unrelatedReport: ItemReport = {
      id: 'found-unrelated-1',
      type: 'found',
      status: 'open',
      title: 'Yellow Cycling Helmet',
      description: 'Bright neon yellow bike helmet left at south stadium gate.',
      category: 'clothing_accessories',
      locationText: 'Athletic Stadium South',
      eventDate: '2026-10-01',
      colors: ['yellow'],
      brand: 'Giro',
      tags: ['helmet', 'cycling'],
      imageUrl: null,
      imageStoragePath: null,
      imageHash: null,
      aiCharacteristics: null,
      reporterId: 'other-uid',
      reporterDisplayName: 'Sam',
      hasVerificationQuestions: false,
      verificationPrompts: [],
      activeClaimId: null,
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    };

    // Matching engine ranks matchingFoundReport and filters out unrelatedReport
    const matches = findRankedMatches(lostReport, [unrelatedReport, matchingFoundReport]);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.candidateReport.id).toBe('found-e2e-1');
    expect(matches[0]?.confidenceLabel).toBe('Strong Potential Match');

    // Match notification generated for lostReport owner
    const matchNotifs = buildPotentialMatchNotifications(lostReport, matches);
    expect(matchNotifs).toHaveLength(1);
    expect(filterAuthorizedNotifications(matchNotifs, 'claimant-uid')).toHaveLength(1);
    expect(filterAuthorizedNotifications(matchNotifs, 'unrelated-uid')).toHaveLength(0);

    // 4. One claim submitted + conflicting second claim blocked
    const answers = [
      {
        questionId: 'vq-1',
        prompt: publicPrompts[0]?.prompt ?? 'What sticker is on the outside of the case?',
        answerText: 'Silver lightning bolt',
      },
    ];
    const validation = validateClaimSubmission({
      report: matchingFoundReport,
      claimantId: 'claimant-uid',
      answers,
      existingClaims: [],
    });
    expect(validation.valid).toBe(true);

    const claim: ClaimRecord = {
      id: buildDeterministicClaimId('found-e2e-1', 'claimant-uid'),
      reportId: 'found-e2e-1',
      finderId: 'finder-uid',
      claimantId: 'claimant-uid',
      claimantDisplayName: 'Alex',
      status: 'submitted',
      answers,
      claimantNote: 'Left near window seat.',
      followUpNote: null,
      reviewerNote: null,
      reviewMode: 'manual_finder_review',
      createdAt: '2026-12-06T15:00:00Z',
      updatedAt: '2026-12-06T15:00:00Z',
    };

    const claimReceivedNotif = buildClaimReceivedNotification(
      claim,
      matchingFoundReport.title,
    );
    expect(claimReceivedNotif.recipientId).toBe('finder-uid');

    // Repeated / conflicting claim by another claimant is rejected
    const conflictingAttempt = validateClaimSubmission({
      report: matchingFoundReport,
      claimantId: 'other-claimant-uid',
      answers,
      existingClaims: [claim],
    });
    expect(conflictingAttempt.valid).toBe(false);

    // 5. Finder review transitions (additional_info_needed -> under_review -> approved)
    expect(
      canTransitionClaimStatus(claim.status, 'additional_info_needed', 'finder'),
    ).toBe(true);
    expect(
      canTransitionClaimStatus('additional_info_needed', 'under_review', 'claimant'),
    ).toBe(true);
    expect(canTransitionClaimStatus('under_review', 'approved', 'finder')).toBe(true);

    const approvedNotif = buildVerificationUpdateNotification(
      { ...claim, reviewerNote: 'Verified manually.' },
      'approved',
      matchingFoundReport.title,
    );
    expect(approvedNotif.type).toBe('verification_status');
    expect(approvedNotif.recipientId).toBe('claimant-uid');

    // 6. Completed recovery -> marked returned + invalid reopen rejected
    expect(canTransitionClaimStatus('approved', 'returned', 'finder')).toBe(true);
    expect(canTransitionReportStatus('claim_pending', 'returned')).toBe(true);
    expect(canTransitionReportStatus('returned', 'open')).toBe(false);

    const recoveredNotif = buildVerificationUpdateNotification(
      claim,
      'returned',
      matchingFoundReport.title,
    );
    expect(recoveredNotif.type).toBe('recovery_confirmed');
    expect(recoveredNotif.recipientId).toBe('claimant-uid');
  });
});
