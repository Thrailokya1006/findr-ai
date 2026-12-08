import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ClaimRecord, ItemReport } from '../types';
import { VerificationPage } from './VerificationPage';

const FOUND_REPORT: ItemReport = {
  id: 'found-200',
  type: 'found',
  status: 'open',
  title: 'Silver Keyring',
  description: 'Found on quad bench.',
  category: 'keys',
  locationText: 'Engineering Quad',
  eventDate: '2026-12-06',
  colors: ['silver'],
  brand: null,
  tags: ['keys'],
  imageUrl: null,
  imageStoragePath: null,
  imageHash: null,
  aiCharacteristics: null,
  reporterId: 'finder-1',
  reporterDisplayName: 'Jordan',
  hasVerificationQuestions: true,
  verificationPrompts: [
    { id: 'vq-1', prompt: 'What mascot charm is attached to the keyring?' },
  ],
  activeClaimId: null,
  createdAt: '2026-12-06T09:00:00Z',
  updatedAt: '2026-12-06T09:00:00Z',
};

describe('VerificationPage security & manual-review workflow', () => {
  it('never exposes expected answers to claimant, validates answers, and labels manual review', async () => {
    const user = userEvent.setup();
    const onSubmitClaim = vi.fn().mockResolvedValue({
      ok: true,
      message: 'Verification answers submitted to manual review queue.',
    });

    const { container } = render(
      <VerificationPage
        reports={[FOUND_REPORT]}
        claims={[]}
        selectedFoundReportId="found-200"
        currentUserId="claimant-1"
        currentUserName="Alex"
        isDemoMode={false}
        onSelectFoundReport={vi.fn()}
        onSubmitClaim={onSubmitClaim}
        onReviewClaim={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/manual finder review \(firestore rules enforced\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/what mascot charm is attached to the keyring/i),
    ).toBeInTheDocument();
    expect(container.textContent).not.toContain('SECRET_EXPECTED_ANSWER');

    // Empty submission shows validation error
    await user.click(
      screen.getByRole('button', { name: /submit verification answers/i }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/please provide an answer/i);
    expect(onSubmitClaim).not.toHaveBeenCalled();

    // Valid answer submission
    await user.type(
      screen.getByLabelText(/what mascot charm is attached to the keyring/i),
      'Brass owl charm',
    );
    await user.click(
      screen.getByRole('button', { name: /submit verification answers/i }),
    );

    await waitFor(() => {
      expect(onSubmitClaim).toHaveBeenCalledTimes(1);
    });
  });

  it('prevents unauthorized non-finders from reviewing claims and allows finder decisions', async () => {
    const user = userEvent.setup();
    const pendingClaim: ClaimRecord = {
      id: 'found-200_claimant-1',
      reportId: 'found-200',
      finderId: 'finder-1',
      claimantId: 'claimant-1',
      claimantDisplayName: 'Alex',
      status: 'submitted',
      answers: [
        {
          questionId: 'vq-1',
          prompt: 'What mascot charm is attached to the keyring?',
          answerText: 'Brass owl charm',
        },
      ],
      claimantNote: 'Lost around noon.',
      followUpNote: null,
      reviewerNote: null,
      reviewMode: 'manual_finder_review',
      createdAt: '2026-12-06T10:00:00Z',
      updatedAt: '2026-12-06T10:00:00Z',
    };

    const { rerender } = render(
      <VerificationPage
        reports={[FOUND_REPORT]}
        claims={[pendingClaim]}
        selectedFoundReportId="found-200"
        currentUserId="claimant-1"
        currentUserName="Alex"
        isDemoMode={false}
        onSelectFoundReport={vi.fn()}
        onSubmitClaim={vi.fn()}
        onReviewClaim={vi.fn()}
      />,
    );

    // Claimant sees Pending Review status and CANNOT see Approve/Reject buttons
    expect(screen.getAllByText(/^pending review$/i).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: /approve claim/i }),
    ).not.toBeInTheDocument();

    // Switch to Finder role -> can request more info or approve
    const onReviewClaim = vi.fn();
    rerender(
      <VerificationPage
        reports={[FOUND_REPORT]}
        claims={[pendingClaim]}
        selectedFoundReportId="found-200"
        currentUserId="finder-1"
        currentUserName="Jordan"
        isDemoMode={false}
        onSelectFoundReport={vi.fn()}
        onSubmitClaim={vi.fn()}
        onReviewClaim={onReviewClaim}
      />,
    );

    await user.click(screen.getByRole('button', { name: /request more info/i }));
    expect(onReviewClaim).toHaveBeenCalledWith(
      'found-200_claimant-1',
      'additional_info_needed',
      'Please share one more identifying detail.',
    );
  });
});
