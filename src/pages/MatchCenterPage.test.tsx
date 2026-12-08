import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_REPORTS } from '../lib/sampleData';
import { MatchCenterPage } from './MatchCenterPage';

describe('MatchCenterPage', () => {
  it('displays match score, strength label, matching highlights, differences/uncertainty, disclaimer, and claim action', async () => {
    const user = userEvent.setup();
    const onInitiateClaim = vi.fn();

    render(
      <MatchCenterPage
        reports={SAMPLE_REPORTS}
        selectedReportId="sample-lost-1"
        onSelectReport={vi.fn()}
        onInitiateClaim={onInitiateClaim}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/strong potential match/i)).toBeInTheDocument();
    });

    expect(
      screen.getByText(
        /similarity ranking only — never proof or probability of ownership/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/matching characteristics/i)).toBeInTheDocument();
    expect(screen.getByText(/differences & uncertainty/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /view candidate/i }));
    expect(screen.getAllByText(/visual characteristics:/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /initiate claim/i }));
    expect(onInitiateClaim).toHaveBeenCalledWith('sample-found-1');
  });
});
