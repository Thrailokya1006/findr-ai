import { describe, expect, it } from 'vitest';
import { findRankedMatches } from './matchingEngine';
import {
  buildClaimReceivedNotification,
  buildPotentialMatchNotifications,
  buildVerificationUpdateNotification,
  filterAuthorizedNotifications,
} from './notifications';
import { SAMPLE_CLAIMS, SAMPLE_REPORTS } from './sampleData';
import { canTransitionReportStatus } from './verificationWorkflow';

describe('Notifications & ownership isolation', () => {
  it('builds potential match notifications with deterministic IDs and filters by recipientId', () => {
    const source = SAMPLE_REPORTS[0];
    expect(source).toBeDefined();
    if (!source) {
      return;
    }

    const matches = findRankedMatches(source, SAMPLE_REPORTS);
    const notifs = buildPotentialMatchNotifications(
      source,
      matches,
      '2026-12-08T10:00:00Z',
    );
    expect(notifs.length).toBeGreaterThan(0);
    expect(notifs[0]?.type).toBe('potential_match');
    expect(notifs[0]?.recipientId).toBe(source.reporterId);

    const firstNotif = notifs[0];
    expect(firstNotif).toBeDefined();
    if (!firstNotif) {
      return;
    }

    const otherUserNotif = {
      ...firstNotif,
      id: 'other-1',
      recipientId: 'unauthorized-user',
    };
    const filtered = filterAuthorizedNotifications(
      [...notifs, otherUserNotif],
      source.reporterId,
    );
    expect(filtered.every((n) => n.recipientId === source.reporterId)).toBe(true);
    expect(filterAuthorizedNotifications(notifs, null)).toEqual([]);
  });

  it('creates claim_received, verification_status, and recovery_confirmed notifications', () => {
    const claim = SAMPLE_CLAIMS[0];
    expect(claim).toBeDefined();
    if (!claim) {
      return;
    }

    const received = buildClaimReceivedNotification(
      claim,
      'Brown Leather Bifold Wallet',
      '2026-12-08T10:05:00Z',
    );
    expect(received.type).toBe('claim_received');
    expect(received.recipientId).toBe(claim.finderId);

    const infoNeeded = buildVerificationUpdateNotification(
      { ...claim, reviewerNote: 'Confirm card color' },
      'additional_info_needed',
      'Brown Leather Bifold Wallet',
      '2026-12-08T10:10:00Z',
    );
    expect(infoNeeded.type).toBe('verification_status');
    expect(infoNeeded.title).toMatch(/additional information needed/i);

    const recovered = buildVerificationUpdateNotification(
      claim,
      'returned',
      'Brown Leather Bifold Wallet',
      '2026-12-08T10:20:00Z',
    );
    expect(recovered.type).toBe('recovery_confirmed');
    expect(recovered.recipientId).toBe(claim.claimantId);
  });
});

describe('Recovery status transitions', () => {
  it('permits valid report recovery transitions and blocks invalid post-return reopening', () => {
    expect(canTransitionReportStatus('open', 'claim_pending')).toBe(true);
    expect(canTransitionReportStatus('claim_pending', 'returned')).toBe(true);
    expect(canTransitionReportStatus('returned', 'archived')).toBe(true);

    // Prevent invalid reopening once recovery is confirmed
    expect(canTransitionReportStatus('returned', 'open')).toBe(false);
    expect(canTransitionReportStatus('archived', 'open')).toBe(false);
    expect(canTransitionReportStatus('open', 'open')).toBe(false);
  });
});
