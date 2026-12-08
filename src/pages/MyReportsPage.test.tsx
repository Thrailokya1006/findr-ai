import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AppNotification, ItemReport } from '../types';
import { MyReportsPage } from './MyReportsPage';

const USER_REPORT: ItemReport = {
  id: 'rep-own-1',
  type: 'lost',
  status: 'open',
  title: 'Sony Headphones',
  description: 'Matte black Sony headphones in grey case.',
  category: 'electronics',
  locationText: 'Central Library',
  eventDate: '2026-12-05',
  colors: ['black'],
  brand: 'Sony',
  tags: ['headphones'],
  imageUrl: null,
  imageStoragePath: null,
  imageHash: null,
  aiCharacteristics: null,
  reporterId: 'u-1',
  reporterDisplayName: 'Alex',
  hasVerificationQuestions: false,
  verificationPrompts: [],
  activeClaimId: null,
  createdAt: '2026-12-05T10:00:00Z',
  updatedAt: '2026-12-05T10:00:00Z',
};

const SAMPLE_NOTIF: AppNotification = {
  id: 'n-1',
  recipientId: 'u-1',
  actorId: 'u-1',
  type: 'potential_match',
  title: 'Strong Potential Match (85/100)',
  message: 'Your lost report overlaps with a found report.',
  reportId: 'rep-own-1',
  claimId: null,
  read: false,
  createdAt: '2026-12-05T12:00:00Z',
};

describe('MyReportsPage notifications and recovery tracking', () => {
  it('shows unread notifications, allows marking read, and requires confirmation before marking returned', async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn();
    const onUpdateStatus = vi.fn().mockResolvedValue(undefined);

    render(
      <MyReportsPage
        user={null}
        firebaseReady={false}
        isDemoMode
        authBusy={false}
        reports={[USER_REPORT]}
        notifications={[SAMPLE_NOTIF]}
        loading={false}
        error={null}
        onLoginGoogle={vi.fn()}
        onLoginGuest={vi.fn()}
        onRefresh={vi.fn().mockResolvedValue(undefined)}
        onUpdateStatus={onUpdateStatus}
        onMarkNotificationRead={onMarkRead}
        onMarkAllNotificationsRead={vi.fn()}
        onOpenNotificationTarget={vi.fn()}
        onReportLost={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('heading', { name: /in-app notifications \(1 unread\)/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^mark read$/i }));
    expect(onMarkRead).toHaveBeenCalledWith(SAMPLE_NOTIF);

    // Requires explicit two-step confirmation before marking returned
    await user.click(screen.getByRole('button', { name: /mark returned/i }));
    expect(onUpdateStatus).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /confirm returned/i }));
    expect(onUpdateStatus).toHaveBeenCalledWith(USER_REPORT, 'returned');
  });
});
