import { describe, expect, it } from 'vitest';
import type { ClaimRecord, ItemReport } from '../types';
import {
  buildDeterministicClaimId,
  canAccessPrivateVerification,
  canTransitionClaimStatus,
  toPublicVerificationPrompts,
  validateClaimSubmission,
  validateFinderQuestions,
} from './verificationWorkflow';

function makeFoundReport(overrides: Partial<ItemReport> = {}): ItemReport {
  return {
    id: 'found-100',
    type: 'found',
    status: 'open',
    title: 'Brown Leather Wallet',
    description: 'Found near library steps.',
    category: 'wallet_id',
    locationText: 'Central Library',
    eventDate: '2026-12-05',
    colors: ['brown'],
    brand: 'Fossil',
    tags: ['wallet'],
    imageUrl: null,
    imageStoragePath: null,
    imageHash: null,
    aiCharacteristics: null,
    reporterId: 'finder-1',
    reporterDisplayName: 'Jordan',
    hasVerificationQuestions: true,
    verificationPrompts: [{ id: 'vq-1', prompt: 'What initials are inside the flap?' }],
    activeClaimId: null,
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
    ...overrides,
  };
}

function makeClaim(overrides: Partial<ClaimRecord> = {}): ClaimRecord {
  return {
    id: 'found-100_claimant-1',
    reportId: 'found-100',
    finderId: 'finder-1',
    claimantId: 'claimant-1',
    claimantDisplayName: 'Alex',
    status: 'submitted',
    answers: [
      {
        questionId: 'vq-1',
        prompt: 'What initials are inside the flap?',
        answerText: 'A.M.',
      },
    ],
    claimantNote: 'Dropped near library.',
    followUpNote: null,
    reviewerNote: null,
    reviewMode: 'manual_finder_review',
    createdAt: '2026-12-05T11:00:00Z',
    updatedAt: '2026-12-05T11:00:00Z',
    ...overrides,
  };
}

describe('Private verification answer isolation & access boundaries', () => {
  it('strips expectedAnswer when producing public verification prompts', () => {
    const validated = validateFinderQuestions([
      {
        id: 'vq-1',
        prompt: 'What initials are embossed inside?',
        hint: 'Inside left flap',
        expectedAnswer: 'TOP_SECRET_A_M',
      },
    ]);

    expect(validated.valid).toBe(true);
    const publicPrompts = toPublicVerificationPrompts(validated.questions);

    expect(publicPrompts).toEqual([
      {
        id: 'vq-1',
        prompt: 'What initials are embossed inside?',
        hint: 'Inside left flap',
      },
    ]);
    expect(JSON.stringify(publicPrompts)).not.toContain('TOP_SECRET_A_M');
  });

  it('denies private verification access to anyone other than the finder', () => {
    expect(canAccessPrivateVerification('finder-1', 'finder-1')).toBe(true);
    expect(canAccessPrivateVerification('finder-1', 'claimant-1')).toBe(false);
    expect(canAccessPrivateVerification('finder-1', null)).toBe(false);
    expect(canAccessPrivateVerification('finder-1', '')).toBe(false);
  });
});

describe('Claim submission validation & repeated claim protection', () => {
  it('rejects self-claims, client-calculated scores, and empty answers', () => {
    const report = makeFoundReport();

    expect(
      validateClaimSubmission({
        report,
        claimantId: 'finder-1',
        answers: [{ questionId: 'vq-1', prompt: 'Q1', answerText: 'A.M.' }],
        existingClaims: [],
      }),
    ).toEqual({
      valid: false,
      error: 'You cannot submit an ownership claim on your own Found report.',
    });

    expect(
      validateClaimSubmission({
        report,
        claimantId: 'claimant-1',
        answers: [{ questionId: 'vq-1', prompt: 'Q1', answerText: 'A.M.' }],
        existingClaims: [],
        extraPayload: { verificationScore: 100 },
      }),
    ).toEqual({
      valid: false,
      error: 'Client-calculated verification scores or expected answers are prohibited.',
    });

    expect(
      validateClaimSubmission({
        report,
        claimantId: 'claimant-1',
        answers: [{ questionId: 'vq-1', prompt: 'Q1', answerText: ' ' }],
        existingClaims: [],
      }).valid,
    ).toBe(false);
  });

  it('blocks repeated submissions by the same user and conflicting active claims', () => {
    const report = makeFoundReport();
    const existing = makeClaim({ claimantId: 'claimant-1', status: 'rejected' });

    expect(buildDeterministicClaimId('found-100', 'claimant-1')).toBe(
      'found-100_claimant-1',
    );

    const repeated = validateClaimSubmission({
      report,
      claimantId: 'claimant-1',
      answers: [{ questionId: 'vq-1', prompt: 'Q1', answerText: 'A.M.' }],
      existingClaims: [existing],
    });
    expect(repeated.valid).toBe(false);
    expect(repeated.error).toMatch(/repeated submissions are blocked/i);

    const conflicting = validateClaimSubmission({
      report,
      claimantId: 'claimant-2',
      answers: [{ questionId: 'vq-1', prompt: 'Q1', answerText: 'A.M.' }],
      existingClaims: [makeClaim({ claimantId: 'claimant-1', status: 'under_review' })],
    });
    expect(conflicting.valid).toBe(false);
    expect(conflicting.error).toMatch(/another active claim/i);
  });
});

describe('Claim status transitions', () => {
  it('enforces valid manual-review transitions and blocks claimant self-approval', () => {
    expect(canTransitionClaimStatus('submitted', 'approved', 'claimant')).toBe(false);
    expect(canTransitionClaimStatus('submitted', 'returned', 'claimant')).toBe(false);
    expect(
      canTransitionClaimStatus('additional_info_needed', 'under_review', 'claimant'),
    ).toBe(true);

    expect(
      canTransitionClaimStatus('submitted', 'additional_info_needed', 'finder'),
    ).toBe(true);
    expect(canTransitionClaimStatus('submitted', 'approved', 'finder')).toBe(true);
    expect(canTransitionClaimStatus('approved', 'returned', 'finder')).toBe(true);

    // Terminal statuses cannot transition further
    expect(canTransitionClaimStatus('rejected', 'approved', 'finder')).toBe(false);
    expect(canTransitionClaimStatus('returned', 'rejected', 'finder')).toBe(false);
  });
});
