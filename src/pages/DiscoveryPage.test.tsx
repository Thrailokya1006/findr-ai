import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_REPORTS } from '../lib/sampleData';
import { GeminiServiceError } from '../services/geminiService';
import { DiscoveryPage } from './DiscoveryPage';

describe('DiscoveryPage unified AI Discovery journey', () => {
  it('validates empty search, completes natural-language journey to modal & claim, and shows empty state on strict filter', async () => {
    const user = userEvent.setup();
    const onInspect = vi.fn();
    const onClaim = vi.fn();

    render(
      <DiscoveryPage
        reports={SAMPLE_REPORTS}
        isDemoMode
        onInspectInMatchCenter={onInspect}
        onStartClaim={onClaim}
      />,
    );

    // 1. Empty submission shows validation error
    await user.click(
      screen.getByRole('button', { name: /extract clues & find matches/i }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      /enter a natural-language description, upload an item photo, or set manual filters/i,
    );

    // 2. Natural-language query -> clue extraction -> ranked match
    await user.type(
      screen.getByLabelText(/natural-language search query/i),
      'I lost black Sony headphones in a grey case with sticker near Central Library',
    );
    await user.click(
      screen.getByRole('button', { name: /extract clues & find matches/i }),
    );

    expect(
      screen.getByRole('heading', { name: /extracted search attributes/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/over-ear wireless headphones in grey zip case/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/matching/i).length).toBeGreaterThan(0);

    // 3. View Full Report modal opens and can initiate claim
    await user.click(screen.getByRole('button', { name: /view full report/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /initiate ownership claim/i }));
    expect(onClaim).toHaveBeenCalledWith('sample-found-1');

    // 4. Applying strict manual category filter produces clean empty state
    await user.selectOptions(screen.getByLabelText(/^category$/i), 'pets');
    expect(
      screen.getByText(/no eligible found reports matched your search and filters/i),
    ).toBeInTheDocument();
  });

  it('does not call Gemini on keystrokes, handles error + retry, and supports local fallback on NOT_CONFIGURED', async () => {
    const user = userEvent.setup();
    const onParseSearchQuery = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network timeout'))
      .mockRejectedValueOnce(
        new GeminiServiceError(
          'NOT_CONFIGURED',
          'Firebase AI Logic is not configured yet.',
        ),
      );

    render(
      <DiscoveryPage
        reports={SAMPLE_REPORTS}
        isDemoMode={false}
        onInspectInMatchCenter={vi.fn()}
        onStartClaim={vi.fn()}
        onParseSearchQuery={onParseSearchQuery}
      />,
    );

    await user.type(
      screen.getByLabelText(/natural-language search query/i),
      'Black Sony headphones',
    );

    // Typing never triggers Gemini
    expect(onParseSearchQuery).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: /extract clues & find matches/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/network timeout/i);
    });

    // Retry calls Gemini again -> hits NOT_CONFIGURED -> offers fallback
    await user.click(screen.getByRole('button', { name: /^retry$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/not configured/i);
    });

    await user.click(
      screen.getByRole('button', { name: /use local heuristic fallback/i }),
    );
    expect(
      screen.getByRole('heading', { name: /local heuristic fallback/i }),
    ).toBeInTheDocument();
  });

  it('supports manual filter-only search without invoking Gemini', async () => {
    const user = userEvent.setup();
    const onParseSearchQuery = vi.fn();

    render(
      <DiscoveryPage
        reports={SAMPLE_REPORTS}
        isDemoMode={false}
        onInspectInMatchCenter={vi.fn()}
        onStartClaim={vi.fn()}
        onParseSearchQuery={onParseSearchQuery}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/^category$/i), 'wallet_id');

    expect(onParseSearchQuery).not.toHaveBeenCalled();
    expect(
      screen.getByRole('heading', { name: /manual filter results/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/brown leather bifold wallet/i)).toBeInTheDocument();
  });
});
