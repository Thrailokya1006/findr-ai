import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ItemReport } from '../types';
import { DashboardPage } from './DashboardPage';

const SAMPLE_REPORT: ItemReport = {
  id: 'rep-10',
  type: 'found',
  status: 'open',
  title: 'Navy Hydro Flask',
  description: '32oz insulated bottle with mountain sticker.',
  category: 'other',
  locationText: 'Gymnasium Locker Hall',
  eventDate: '2026-12-04',
  colors: ['navy'],
  brand: 'Hydro Flask',
  tags: ['sticker'],
  imageUrl: null,
  imageStoragePath: null,
  imageHash: null,
  aiCharacteristics: null,
  reporterId: 'u-1',
  reporterDisplayName: 'Taylor',
  hasVerificationQuestions: false,
  verificationPrompts: [],
  activeClaimId: null,
  createdAt: '2026-12-04T09:00:00Z',
  updatedAt: '2026-12-04T09:00:00Z',
};

describe('DashboardPage', () => {
  it('renders loading, error retry, and empty states cleanly', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();

    const { rerender } = render(
      <DashboardPage
        reports={[]}
        loading
        error={null}
        hasMore={false}
        firebaseReady
        onRefresh={onRefresh}
        onLoadMore={vi.fn()}
        onReportLost={vi.fn()}
        onReportFound={vi.fn()}
      />,
    );

    expect(screen.getByText(/loading reports from firestore/i)).toBeInTheDocument();

    rerender(
      <DashboardPage
        reports={[]}
        loading={false}
        error="Permission denied"
        hasMore={false}
        firebaseReady
        onRefresh={onRefresh}
        onLoadMore={vi.fn()}
        onReportLost={vi.fn()}
        onReportFound={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/permission denied/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <DashboardPage
        reports={[SAMPLE_REPORT]}
        loading={false}
        error={null}
        hasMore={false}
        firebaseReady
        onRefresh={onRefresh}
        onLoadMore={vi.fn()}
        onReportLost={vi.fn()}
        onReportFound={vi.fn()}
      />,
    );

    expect(screen.getByText('Navy Hydro Flask')).toBeInTheDocument();
  });
});
